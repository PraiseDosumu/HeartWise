"""Similarity search over the WHO ChromaDB knowledge base."""
import logging
import os
from functools import lru_cache

from app.rag.ingest import get_collection

logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def _collection():
    return get_collection()


def retrieve(query: str, k: int | None = None) -> list[dict]:
    k = k or int(os.getenv("RAG_TOP_K", "4"))
    try:
        collection = _collection()
        count = collection.count()
        if count == 0:
            return []
        result = collection.query(query_texts=[query], n_results=min(k, count))
    except Exception:
        logger.warning("RAG retrieval unavailable (vector store empty or chromadb missing)")
        return []

    chunks = []
    for text, meta, distance in zip(
        result["documents"][0], result["metadatas"][0], result["distances"][0]
    ):
        chunks.append(
            {
                "text": text,
                "source": meta.get("source", "WHO"),
                "page": meta.get("page") or None,
                "score": round(1 - distance, 3),
            }
        )
    return chunks


def unique_sources(chunks: list[dict]) -> list[dict]:
    seen, sources = set(), []
    for c in chunks:
        key = (c["source"], c["page"])
        if key not in seen:
            seen.add(key)
            sources.append({"source": c["source"], "page": c["page"]})
    return sources
