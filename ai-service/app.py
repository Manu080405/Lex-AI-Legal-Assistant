
import json
import os
from pathlib import Path
from io import BytesIO

import requests
import faiss
import numpy as np

from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer
from PyPDF2 import PdfReader


# ============================================================
# CONFIGURATION — NVIDIA NIM
# ============================================================

BASE_DIR = Path(__file__).resolve().parent

# Load .env from the same directory as app.py
load_dotenv(dotenv_path=BASE_DIR / ".env")

LLM_MODEL = "mistralai/mistral-large-4-1t-a52b"

NVIDIA_API_URL = "https://integrate.api.nvidia.com/v1/chat/completions"
NVIDIA_API_KEY = os.getenv("NVIDIA_API_KEY", "").strip()

EMBED_MODEL_NAME = "BAAI/bge-large-en-v1.5"

INSTRUCTION = (
    "Represent this legal query for retrieving relevant criminal law sections: "
)

TOP_K = 5
DOC_TOP_K = 3
SIM_THRESHOLD = 0.50

MAX_TOKENS = 4096
LLM_TIMEOUT = 240

if not NVIDIA_API_KEY:
    raise RuntimeError(
        "NVIDIA_API_KEY is missing. Add it to the .env file "
        "inside the ai-service directory."
    )


# ============================================================
# LOAD EMBEDDING MODEL AND FAISS INDEX
# ============================================================

print("Loading embedding model...", flush=True)

embed_model = SentenceTransformer(
    EMBED_MODEL_NAME,
    device="cpu"
)

print("Loading FAISS index...", flush=True)

index = faiss.read_index(
    str(BASE_DIR / "faiss_index_bge_large.bin")
)

print("Loading BNS dataset...", flush=True)

with open(
    BASE_DIR / "bns_ipc_map_updated.json",
    "r",
    encoding="utf-8"
) as f:
    sections = json.load(f)

# Preserve your existing dataset alignment
sections = sections[59:]

print(f"Loaded {index.ntotal} indexed sections", flush=True)


# ============================================================
# FASTAPI
# ============================================================

app = FastAPI(
    title="Legal Hybrid RAG - NVIDIA NIM"
)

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
    return [
        text[i:i + size]
        for i in range(0, len(text), size)
        if text[i:i + size].strip()
    ]


@app.post("/upload-document")
async def upload_document(file: UploadFile = File(...)):
    global document_index, document_chunks

    try:
        content = await file.read()

        if file.filename.lower().endswith(".pdf"):
            reader = PdfReader(BytesIO(content))

            text = ""

            for page in reader.pages:
                text += page.extract_text() or ""

        else:
            text = content.decode("utf-8")

        document_chunks = chunk_text(text)

        if not document_chunks:
            return {
                "message": "Empty document",
                "chunks": 0
            }

        embeddings = embed_model.encode(
            document_chunks,
            normalize_embeddings=True,
            convert_to_numpy=True
        )

        dimension = embeddings.shape[1]

        document_index = faiss.IndexFlatIP(dimension)

        document_index.add(
            np.asarray(embeddings, dtype=np.float32)
        )

        print(
            f"Document indexed: {len(document_chunks)} chunks",
            flush=True
        )

        return {
            "message": "Document indexed successfully",
            "chunks": len(document_chunks)
        }

    except Exception as e:
        print(f"Document upload error: {str(e)}", flush=True)

        raise HTTPException(
            status_code=500,
            detail="Document processing failed."
        )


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

    similarities, indices = index.search(
        query_embedding,
        TOP_K
    )

    results = []
    seen = set()

    for idx, similarity in zip(indices[0], similarities[0]):

        if idx < 0 or idx >= len(sections):
            continue

        if similarity < SIM_THRESHOLD:
            continue

        sec = sections[idx]

        section_id = sec.get("section_id")

        if section_id in seen:
            continue

        seen.add(section_id)

        results.append({
            "section_id": section_id,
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

    similarities, indices = document_index.search(
        query_embedding,
        DOC_TOP_K
    )

    results = []

    for idx in indices[0]:

        if 0 <= idx < len(document_chunks):
            results.append(document_chunks[idx])

    return results


# ============================================================
# STRICT LEGAL ANALYSIS PROMPT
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
You are a senior criminal law judge applying STRICT statutory
interpretation under the Bharatiya Nyaya Sanhita (BNS), 2023.

You must conduct ingredient-level judicial scrutiny.

ABSOLUTE RULES:

1. Use ONLY the provided statutory text and document extracts.
2. Do NOT import external legal knowledge.
3. Do NOT assume intention unless explicitly stated.
4. If ANY essential ingredient is not satisfied, the section
   MUST be rejected.
5. Do NOT stretch statutory language.
6. Do NOT hallucinate punishment.
7. If facts are insufficient, explicitly state insufficiency.

====================================================
PHASE 0 — FACTUAL BREAKDOWN
====================================================

Extract from CASE FACTS strictly:

- Material Acts (actus reus)
- Mental State (mens rea)
- Victim (if mentioned)
- Property involved (if any)
- Harm caused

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

Declare:
"Section excluded due to incomplete statutory satisfaction."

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

List ONLY fully satisfied sections.

EXCLUDED SECTION(S):

List rejected sections with short reason.

FINAL LEGAL CONCLUSION:

Most legally sustainable classification strictly based on
ingredient satisfaction.

CONFIDENCE LEVEL:

High / Moderate / Limited

If no section fully satisfies all essential ingredients,
state clearly:

"No section conclusively applies based on available facts."

Maintain formal judicial tone.

No advisory language.
No speculation.
No partial application.
"""


# ============================================================
# NVIDIA NIM STREAMING
# ============================================================

def stream_llm(prompt):

    headers = {
        "Authorization": f"Bearer {NVIDIA_API_KEY}",
        "Accept": "text/event-stream",
        "Content-Type": "application/json"
    }

    payload = {
        "model": LLM_MODEL,

        "messages": [
            {
                "role": "user",
                "content": prompt
            }
        ],

        "max_tokens": MAX_TOKENS,
        "temperature": 0.05,
        "top_p": 1,
        "stream": True
    }

    response = None
    received_content = False

    try:

        print("NVIDIA: Sending request...", flush=True)

        response = requests.post(
            NVIDIA_API_URL,
            headers=headers,
            json=payload,
            stream=True,
            timeout=(30, LLM_TIMEOUT)
        )

        print(
            "NVIDIA: HTTP status:",
            response.status_code,
            flush=True
        )

        response.raise_for_status()

        content_type = response.headers.get(
            "Content-Type",
            ""
        )

        print(
            "NVIDIA: Content-Type:",
            content_type,
            flush=True
        )

        for line in response.iter_lines(
            decode_unicode=True
        ):

            if not line:
                continue

            # Handle either bytes or strings
            if isinstance(line, bytes):
                line = line.decode("utf-8", errors="ignore")

            line = line.strip()

            if not line.startswith("data:"):
                continue

            data = line[len("data:"):].strip()

            if data == "[DONE]":
                print(
                    "NVIDIA: Stream completed",
                    flush=True
                )
                break

            try:

                chunk = json.loads(data)

                choices = chunk.get("choices", [])

                if not choices:
                    continue

                delta = choices[0].get("delta", {})

                # IMPORTANT:
                # Do not send reasoning_content to the frontend.
                # Only stream the actual assistant answer.
                content = delta.get("content")

                if content:

                    received_content = True

                    yield content

            except json.JSONDecodeError:

                print(
                    "NVIDIA: Invalid SSE JSON chunk",
                    flush=True
                )

                continue

        if not received_content:

            print(
                "NVIDIA: No answer content received.",
                flush=True
            )

            yield (
                "\n\n[No answer content was received from NVIDIA. "
                "Please try again or check the model's API response.]"
            )

    except requests.exceptions.HTTPError as e:

        error_details = ""

        if response is not None:
            error_details = response.text[:2000]

        print(
            f"NVIDIA HTTP Error: {str(e)}",
            flush=True
        )

        print(
            f"NVIDIA Error Details: {error_details}",
            flush=True
        )

        yield (
            "\n\n[AI SERVICE ERROR: NVIDIA API rejected the request. "
            "Check the AI service terminal for details.]"
        )

    except requests.exceptions.Timeout:

        print(
            "NVIDIA request timed out.",
            flush=True
        )

        yield (
            "\n\n[AI SERVICE ERROR: NVIDIA request timed out. "
            "Please try again.]"
        )

    except requests.exceptions.RequestException as e:

        print(
            f"NVIDIA connection error: {str(e)}",
            flush=True
        )

        yield (
            "\n\n[AI SERVICE ERROR: Could not connect to NVIDIA.]"
        )

    except Exception as e:

        print(
            f"Unexpected NVIDIA error: {str(e)}",
            flush=True
        )

        yield (
            "\n\n[AI SERVICE ERROR: Unexpected error occurred.]"
        )

    finally:

        if response is not None:
            response.close()


# ============================================================
# COMPLETE RAG PIPELINE
# ============================================================

def analyze_case_stream(case_description):

    def generator():

        try:

            print(
                "1. Received case:",
                case_description,
                flush=True
            )

            retrieved_sections = search_sections(
                case_description
            )

            print(
                "2. Retrieved sections:",
                len(retrieved_sections),
                flush=True
            )

            doc_chunks = search_document(
                case_description
            )

            print(
                "3. Retrieved document chunks:",
                len(doc_chunks),
                flush=True
            )

            prompt = build_prompt(
                case_description,
                retrieved_sections,
                doc_chunks
            )

            print(
                "4. Prompt length:",
                len(prompt),
                flush=True
            )

            print(
                "5. Starting NVIDIA generation...",
                flush=True
            )

            for chunk in stream_llm(prompt):

                yield chunk

            print(
                "6. Analysis stream finished.",
                flush=True
            )

        except Exception as e:

            print(
                f"RAG pipeline error: {str(e)}",
                flush=True
            )

            yield (
                "\n\n[AI SERVICE ERROR: The legal analysis "
                "pipeline encountered an error.]"
            )

    return generator()


# ============================================================
# ENDPOINTS
# ============================================================

@app.post("/analyze-stream")
def analyze_stream(request: QueryRequest):

    if not request.case_description.strip():

        raise HTTPException(
            status_code=400,
            detail="Case description cannot be empty."
        )

    return StreamingResponse(
        analyze_case_stream(
            request.case_description
        ),
        media_type="text/plain",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no"
        }
    )


@app.get("/")
def root():

    return {
        "message": (
            f"Legal Hybrid RAG Running with NVIDIA NIM: {LLM_MODEL}"
        )
    }
