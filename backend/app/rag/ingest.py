"""Build the ChromaDB vector store from WHO documents in knowledge_base/.

Run from backend/:
    python -m app.rag.ingest
"""
from pathlib import Path

RAG_DIR = Path(__file__).resolve().parent
KNOWLEDGE_BASE_DIR = RAG_DIR / "knowledge_base"
VECTOR_STORE_DIR = RAG_DIR / "vector_store"
COLLECTION_NAME = "who_lifestyle"

CHUNK_SIZE = 1200
CHUNK_OVERLAP = 200
SUPPORTED_EXTENSIONS = {".pdf", ".txt", ".md"}


def get_client():
    import chromadb

    VECTOR_STORE_DIR.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=str(VECTOR_STORE_DIR))


def get_collection(client=None):
    client = client or get_client()
    return client.get_or_create_collection(COLLECTION_NAME, metadata={"hnsw:space": "cosine"})


def load_documents():
    for path in sorted(KNOWLEDGE_BASE_DIR.rglob("*")):
        if path.suffix.lower() not in SUPPORTED_EXTENSIONS or path.name.lower() == "readme.md":
            continue
        if path.suffix.lower() == ".pdf":
            from pypdf import PdfReader

            reader = PdfReader(str(path))
            for page_no, page in enumerate(reader.pages, start=1):
                text = (page.extract_text() or "").strip()
                if text:
                    yield text, path.name, page_no
        else:
            text = path.read_text(encoding="utf-8").strip()
            if text:
                yield text, path.name, None


def chunk_text(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    text = " ".join(text.split())
    chunks, start = [], 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):
            boundary = max(text.rfind(". ", start, end), text.rfind("\n", start, end))
            if boundary > start + size // 2:
                end = boundary + 1
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks


def main():
    KNOWLEDGE_BASE_DIR.mkdir(parents=True, exist_ok=True)
    client = get_client()
    try:
        client.delete_collection(COLLECTION_NAME)
    except Exception:
        pass
    collection = get_collection(client)

    ids, documents, metadatas = [], [], []
    for text, source, page in load_documents():
        for i, chunk in enumerate(chunk_text(text)):
            ids.append(f"{source}-p{page or 0}-c{i}")
            documents.append(chunk)
            metadatas.append({"source": source, "page": page or 0})

    if not documents:
        print(f"No WHO documents found in {KNOWLEDGE_BASE_DIR}. Add PDF/TXT/MD files and run again.")
        return

    for i in range(0, len(documents), 100):
        collection.add(
            ids=ids[i : i + 100],
            documents=documents[i : i + 100],
            metadatas=metadatas[i : i + 100],
        )

    sources = sorted({m["source"] for m in metadatas})
    print(f"Indexed {len(documents)} chunks from {len(sources)} file(s): {', '.join(sources)}")


if __name__ == "__main__":
    main()
