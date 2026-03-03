# import json
# import requests
# import faiss
# import numpy as np
# from fastapi import FastAPI, UploadFile, File
# from fastapi.responses import StreamingResponse
# from fastapi.middleware.cors import CORSMiddleware
# from pydantic import BaseModel
# from sentence_transformers import SentenceTransformer
# from PyPDF2 import PdfReader
# from io import BytesIO

# # ============================================================
# # CONFIG
# # ============================================================

# OLLAMA_URL = "http://localhost:11434/api/generate"
# LLM_MODEL = "gemma3:12b"   # HIS MODEL

# EMBED_MODEL_NAME = "BAAI/bge-large-en-v1.5"
# INSTRUCTION = "Represent this legal query for retrieving relevant criminal law sections: "

# TOP_K = 5
# SIM_THRESHOLD = 0.55
# MAX_TOKENS = 1200
# LLM_TIMEOUT = 300

# DOC_TOP_K = 3

# # ============================================================
# # LOAD MODELS
# # ============================================================

# print("Loading embedding model...")
# embed_model = SentenceTransformer(EMBED_MODEL_NAME, device="cpu")

# print("Loading FAISS index...")
# index = faiss.read_index("faiss_index_bge_large.bin")

# print("Loading BNS dataset...")
# with open("bns_ipc_map_updated.json", "r", encoding="utf-8") as f:
#     sections = json.load(f)

# sections = sections[59:]
# print(f"Loaded {index.ntotal} indexed sections")

# # ============================================================
# # FASTAPI
# # ============================================================

# app = FastAPI(title="Legal RAG API - Gemma Production Mode")

# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=["*"],
#     allow_credentials=True,
#     allow_methods=["*"],
#     allow_headers=["*"],
# )

# class QueryRequest(BaseModel):
#     case_description: str

# # ============================================================
# # DOCUMENT MEMORY
# # ============================================================

# document_index = None
# document_chunks = []

# def chunk_text(text, size=800):
#     return [text[i:i+size] for i in range(0, len(text), size)]

# @app.post("/upload-document")
# async def upload_document(file: UploadFile = File(...)):
#     global document_index, document_chunks

#     content = await file.read()

#     if file.filename.endswith(".pdf"):
#         reader = PdfReader(BytesIO(content))
#         text = ""
#         for page in reader.pages:
#             text += page.extract_text() or ""
#     else:
#         text = content.decode("utf-8")

#     document_chunks = chunk_text(text)

#     embeddings = embed_model.encode(
#         document_chunks,
#         normalize_embeddings=True,
#         convert_to_numpy=True
#     )

#     dimension = embeddings.shape[1]
#     document_index = faiss.IndexFlatIP(dimension)
#     document_index.add(embeddings)

#     return {"message": "Document indexed", "chunks": len(document_chunks)}

# # ============================================================
# # RETRIEVAL
# # ============================================================

# def embed_query(query):
#     return embed_model.encode(
#         [INSTRUCTION + query],
#         normalize_embeddings=True,
#         convert_to_numpy=True
#     )

# def search_sections(query):
#     query_embedding = embed_query(query)
#     similarities, indices = index.search(query_embedding, TOP_K)

#     results = []
#     seen = set()

#     for idx, similarity in zip(indices[0], similarities[0]):
#         if similarity < SIM_THRESHOLD:
#             continue

#         sec = sections[idx]

#         if sec["section_id"] in seen:
#             continue

#         seen.add(sec["section_id"])

#         results.append({
#             "section_id": sec["section_id"],
#             "title": sec.get("title"),
#             "content": sec.get("search_content")
#         })

#     return results

# def search_document(query):
#     global document_index, document_chunks

#     if document_index is None:
#         return []

#     query_embedding = embed_model.encode(
#         [query],
#         normalize_embeddings=True,
#         convert_to_numpy=True
#     )

#     similarities, indices = document_index.search(query_embedding, DOC_TOP_K)

#     return [document_chunks[i] for i in indices[0]]

# # ============================================================
# # HIS ORIGINAL HEAVY PROMPT (USED FOR BOTH)
# # ============================================================

# def build_prompt(user_query, retrieved_sections, doc_chunks):

#     statutory_context = ""
#     for sec in retrieved_sections:
#         statutory_context += f"""
# Section ID: {sec['section_id']}
# Title: {sec['title']}
# Definition:
# {sec['content']}
# ----------------------------------------------------
# """

#     document_context = ""
#     for chunk in doc_chunks:
#         document_context += f"""
# Document Extract:
# {chunk}
# ----------------------------------------------------
# """

#     return f"""
# You are an expert legal analyst specializing in Indian criminal law under the Bharatiya Nyaya Sanhita (BNS), 2023.

# ═══════════════════════════════════════════════════════════
# CASE DETAILS:
# ═══════════════════════════════════════════════════════════
# {user_query}

# ═══════════════════════════════════════════════════════════
# CANDIDATE BNS SECTIONS:
# ═══════════════════════════════════════════════════════════
# {statutory_context}

# ═══════════════════════════════════════════════════════════
# DOCUMENT CONTEXT (if relevant):
# ═══════════════════════════════════════════════════════════
# {document_context}

# YOUR TASK:

# PHASE 1 – STRICT FILTERING:
# For each candidate section:
# - Verify actus reus strictly
# - Verify mens rea strictly
# - Verify ALL essential ingredients
# - Exclude section if any ingredient missing

# PHASE 2 – DETAILED ANALYSIS:

# For each applicable section provide:

# APPLICABLE SECTION:
# [Exact Section ID – Title]

# SECTION DEFINITION:
# [Quote exact statutory text]

# ESSENTIAL INGREDIENTS:
# [List clearly]

# CASE FACT MATCHING:
# ✓ / ✗ / ⚠ with explanation

# LEGAL REASONING:
# Strict statutory reasoning only.

# If no section conclusively applies, clearly state so.

# FINAL LEGAL CONCLUSION:
# Most legally sustainable classification.

# Maintain professional judicial tone.
# """

# # ============================================================
# # STREAM LLM
# # ============================================================

# def stream_llm(prompt):
#     response = requests.post(
#         OLLAMA_URL,
#         json={
#             "model": LLM_MODEL,
#             "prompt": prompt,
#             "temperature": 0.05,
#             "top_p": 0.85,
#             "num_predict": MAX_TOKENS,
#             "stream": True
#         },
#         stream=True,
#         timeout=LLM_TIMEOUT
#     )

#     response.raise_for_status()

#     for line in response.iter_lines():
#         if line:
#             data = json.loads(line.decode("utf-8"))
#             if "response" in data:
#                 yield data["response"]

# # ============================================================
# # PIPELINE
# # ============================================================

# def analyze_case_stream(case_description):

#     def generator():

#         retrieved_sections = search_sections(case_description)
#         doc_chunks = search_document(case_description)

#         prompt = build_prompt(case_description, retrieved_sections, doc_chunks)

#         for chunk in stream_llm(prompt):
#             yield chunk

#     return generator()

# # ============================================================
# # ENDPOINTS
# # ============================================================

# @app.post("/analyze-stream")
# def analyze_stream(request: QueryRequest):
#     return StreamingResponse(
#         analyze_case_stream(request.case_description),
#         media_type="text/plain"
#     )

# @app.get("/")
# def root():
#     return {
#         "message": f"Gemma Legal RAG Running with Model: {LLM_MODEL}"
#     }