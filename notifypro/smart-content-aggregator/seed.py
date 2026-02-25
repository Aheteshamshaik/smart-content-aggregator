import sys
import os

# Add current directory to path so imports work
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from database.db import init_db
from ai.nlp_engine import get_nlp_engine
import numpy as np
import sqlite3

# Initialize database if needed
if not os.path.exists("database/aggregator.db"):
    init_db()

engine = get_nlp_engine()
conn = sqlite3.connect("database/aggregator.db")
conn.row_factory = sqlite3.Row

# Hardcoded diverse URLs for seeding
SEED_URLS = [
    "https://techcrunch.com/2024/02/15/openai-sora-generative-ai-video/",
    "https://www.wired.com/story/ai-chatbots-hallucinate-less-study/",
    "https://www.theverge.com/2024/2/14/24072706/google-gemini-1-5-pro-ai-model-context-window",
    "https://techcrunch.com/2024/02/16/y-combinator-winter-2024-startups/",
    "https://www.cnbc.com/2024/02/15/tech-layoffs-continue-in-2024-with-cisco-instacart-and-others.html",
    "https://www.nature.com/articles/d41586-024-00443-4", # Science - JWST
    "https://www.space.com/intuitive-machines-im-1-moon-lander-launch-success",
    "https://techcrunch.com/2024/02/13/nvidia-chat-with-rtx-local-ai/",
    "https://www.bloomberg.com/news/articles/2024-02-14/bitcoin-btc-tops-52-000-as-crypto-rally-gains-momentum",
    "https://www.reuters.com/technology/cybersecurity/us-disrupts-russian-military-hackers-router-botnet-fbi-says-2024-02-15/"
]

print(f"Starting to seed {len(SEED_URLS)} articles...")

for url in SEED_URLS:
    print(f"Processing: {url}")
    
    # Check if exists
    existing = conn.execute('SELECT id FROM articles WHERE url = ?', (url,)).fetchone()
    if existing:
        print(f"  -> Already in database (ID: {existing['id']})")
        continue

    # Process article
    result = engine.process_article(url)
    if not result:
        print(f"  -> Failed to scrape/process")
        continue

    # Save to DB
    try:
        embedding_bytes = result['embedding'].tobytes() if result['embedding'] is not None else None
        
        cursor = conn.execute('''
            INSERT INTO articles (url, title, domain, summary, category, content, embedding)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (
            result['url'], 
            result['title'], 
            result['domain'], 
            result['summary'], 
            result['category'], 
            result['content'], 
            embedding_bytes
        ))
        conn.commit()
        print(f"  -> Saved successfully (ID: {cursor.lastrowid}) - Category: {result['category']}")
    except Exception as e:
        print(f"  -> DB Error: {e}")

conn.close()
print("Seeding complete.")
