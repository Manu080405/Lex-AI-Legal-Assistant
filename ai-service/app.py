import json
import requests
import faiss
import numpy as np
from fastapi import FastAPI, UploadFile, File
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer
from PyPDF2 import PdfReader
from io import BytesIO

# ============================================================
# CONFIG (LLAMA ONLY)
# ============================================================

LLM_MODEL = "llama3:8b-instruct-q5_0"
OLLAMA_URL = "http://localhost:11434/api/generate"

EMBED_MODEL_NAME = "BAAI/bge-large-en-v1.5"
INSTRUCTION = "Represent this legal query for retrieving relevant criminal law sections: "

TOP_K = 5
DOC_TOP_K = 3
SIM_THRESHOLD = 0.50
MAX_TOKENS = 1000
LLM_TIMEOUT = 240

# ============================================================
# LOAD MODELS
# ============================================================

print("Loading embedding model...")
embed_model = SentenceTransformer(EMBED_MODEL_NAME, device="cpu")

print("Loading FAISS index...")
index = faiss.read_index("faiss_index_bge_large.bin")

print("Loading BNS dataset...")
with open("bns_ipc_map_updated.json", "r", encoding="utf-8") as f:
    sections = json.load(f)

sections = sections[59:]
print(f"Loaded {index.ntotal} indexed sections")

# ============================================================
# FASTAPI
# ============================================================

app = FastAPI(title="Legal Hybrid RAG - Llama Mode")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class QueryRequest(BaseModel):
    case_description: str

# ============================================================
# DOCUMENT MEMORY
# ============================================================

document_index = None
document_chunks = []

def chunk_text(text, size=800):
    return [text[i:i+size] for i in range(0, len(text), size)]

@app.post("/upload-document")
async def upload_document(file: UploadFile = File(...)):
    global document_index, document_chunks

    content = await file.read()

    # PDF Support
    if file.filename.endswith(".pdf"):
        reader = PdfReader(BytesIO(content))
        text = ""
        for page in reader.pages:
            text += page.extract_text() or ""
    else:
        text = content.decode("utf-8")

    document_chunks = chunk_text(text)

    if not document_chunks:
        return {"message": "Empty document"}

    embeddings = embed_model.encode(
        document_chunks,
        normalize_embeddings=True,
        convert_to_numpy=True
    )

    dimension = embeddings.shape[1]
    document_index = faiss.IndexFlatIP(dimension)
    document_index.add(embeddings)

    return {"message": "Document indexed successfully", "chunks": len(document_chunks)}

# ============================================================
# RETRIEVAL
# ============================================================

def embed_query(query):
    return embed_model.encode(
        [INSTRUCTION + query],
        normalize_embeddings=True,
        convert_to_numpy=True
    )

def search_sections(query):
    query_embedding = embed_query(query)
    similarities, indices = index.search(query_embedding, TOP_K)

    results = []
    seen = set()

    for idx, similarity in zip(indices[0], similarities[0]):
        if similarity < SIM_THRESHOLD:
            continue

        sec = sections[idx]

        if sec["section_id"] in seen:
            continue

        seen.add(sec["section_id"])

        results.append({
            "section_id": sec["section_id"],
            "title": sec.get("title"),
            "content": sec.get("search_content")
        })

    return results

def search_document(query):
    global document_index, document_chunks

    if document_index is None:
        return []

    query_embedding = embed_model.encode(
        [query],
        normalize_embeddings=True,
        convert_to_numpy=True
    )

    similarities, indices = document_index.search(query_embedding, DOC_TOP_K)

    return [document_chunks[i] for i in indices[0]]

# ============================================================
# 🔥 UNIFIED STRICT PROMPT (SAME FOR DOC + MANUAL)
# ============================================================

def build_prompt(user_query, retrieved_sections, doc_chunks):

    statute_context = ""
    for sec in retrieved_sections:
        statute_context += f"""
----------------------------------------------------
Section ID: {sec['section_id']}
Title: {sec['title']}
Statutory Text:
{sec['content']}
----------------------------------------------------
"""

    document_context = ""
    for chunk in doc_chunks:
        document_context += f"""
----------------------------------------------------
DOCUMENT EXTRACT:
{chunk}
----------------------------------------------------
"""

    return f"""
You are a senior criminal law judge applying STRICT statutory interpretation under the Bharatiya Nyaya Sanhita (BNS), 2023.

You must conduct ingredient-level judicial scrutiny.

ABSOLUTE RULES:

1. Use ONLY the provided statutory text and document extracts.
2. Do NOT import external legal knowledge.
3. Do NOT assume intention unless explicitly stated.
4. If ANY essential ingredient is not satisfied → the section MUST be rejected.
5. Do NOT stretch statutory language.
6. Do NOT hallucinate punishment.
7. If facts are insufficient → explicitly state insufficiency.

====================================================
PHASE 0 — FACTUAL BREAKDOWN
====================================================

Extract from CASE FACTS strictly:

• Material Acts (actus reus)  
• Mental State (mens rea)  
• Victim (if mentioned)  
• Property involved (if any)  
• Harm caused  

Do NOT infer beyond stated facts.

CASE FACTS:
{user_query}

====================================================
STATUTORY CONTEXT
====================================================
{statute_context}

====================================================
DOCUMENT CONTEXT (if any)
====================================================
{document_context}

====================================================
PHASE 1 — SECTION-WISE ANALYSIS
====================================================

For EACH candidate section:

SECTION: Section ID - Title

STEP 1 — STATUTORY DEFINITION  
Quote relevant statutory text exactly.

STEP 2 — ESSENTIAL INGREDIENTS  
List each essential ingredient separately.

STEP 3 — INGREDIENT MATCHING GRID  
For EACH ingredient:

Ingredient:  
Match Status: ✓ / ✗ / ⚠  
Reasoning: (fact-based only)

If ANY ingredient = ✗  
→ Declare: "Section excluded due to incomplete statutory satisfaction."

STEP 4 — ACTUS REUS VERIFICATION  
Strictly confirm physical element.

STEP 5 — MENS REA VERIFICATION  
Strictly confirm mental element.

STEP 6 — JUDICIAL SUSTAINABILITY TEST  
Would prosecution sustain this charge solely on provided facts?

====================================================
PHASE 2 — CLASSIFICATION RESULT
====================================================

APPLICABLE SECTION(S):  
(List ONLY fully satisfied sections)

EXCLUDED SECTION(S):  
(List rejected sections with short reason)

FINAL LEGAL CONCLUSION:  
Most legally sustainable classification strictly based on ingredient satisfaction.

CONFIDENCE LEVEL:  
High / Moderate / Limited

If no section fully satisfies all essential ingredients, state clearly:

"No section conclusively applies based on available facts."

Maintain formal judicial tone.
No advisory language.
No speculation.
No partial application.
"""

# ============================================================
# STREAM LLM
# ============================================================

def stream_llm(prompt):
    response = requests.post(
        OLLAMA_URL,
        json={
            "model": LLM_MODEL,
            "prompt": prompt,
            "temperature": 0.05,
            "top_p": 0.85,
            "num_predict": MAX_TOKENS,
            "stream": True
        },
        stream=True,
        timeout=LLM_TIMEOUT
    )

    response.raise_for_status()

    for line in response.iter_lines():
        if line:
            data = json.loads(line.decode("utf-8"))
            if "response" in data:
                yield data["response"]

# ============================================================
# PIPELINE
# ============================================================

def analyze_case_stream(case_description):

    def generator():

        retrieved_sections = search_sections(case_description)
        doc_chunks = search_document(case_description)

        prompt = build_prompt(case_description, retrieved_sections, doc_chunks)

        for chunk in stream_llm(prompt):
            yield chunk

    return generator()

# ============================================================
# ENDPOINTS
# ============================================================

@app.post("/analyze-stream")
def analyze_stream(request: QueryRequest):
    return StreamingResponse(
        analyze_case_stream(request.case_description),
        media_type="text/plain"
    )

@app.get("/")
def root():
    return {
        "message": f"Legal Hybrid RAG Running with Model: {LLM_MODEL}"
    }