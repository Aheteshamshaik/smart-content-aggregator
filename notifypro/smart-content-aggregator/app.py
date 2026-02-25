import os
from flask import Flask, render_template, request, jsonify
from flask_cors import CORS
from database.db import init_db, get_db_connection
from ai.nlp_engine import get_nlp_engine
import numpy as np

app = Flask(__name__)
CORS(app)

# Initialize database
if not os.path.exists("database/aggregator.db"):
    init_db()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/articles', methods=['GET'])
def get_articles():
    conn = get_db_connection()
    articles = conn.execute('SELECT id, url, title, domain, summary, category, published_at FROM articles ORDER BY published_at DESC LIMIT 50').fetchall()
    conn.close()
    return jsonify([dict(row) for row in articles])

@app.route('/api/scrape', methods=['POST'])
def scrape_article():
    data = request.json
    url = data.get('url')
    if not url:
        return jsonify({"error": "URL is required"}), 400
    
    # Check if article already exists
    conn = get_db_connection()
    existing = conn.execute('SELECT id, title FROM articles WHERE url = ?', (url,)).fetchone()
    if existing:
        conn.close()
        return jsonify({
            "message": "Article already exists in database", 
            "id": existing['id'],
            "title": existing['title']
        }), 200

    # Run NLP pipeline
    engine = get_nlp_engine()
    result = engine.process_article(url)
    
    if not result:
         conn.close()
         return jsonify({"error": "Failed to scrape or process article"}), 500

    # Save to DB
    try:
        # Convert numpy array embedding to bytes for SQLite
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
        article_id = cursor.lastrowid
        
        return jsonify({
            "message": "Article processed successfully",
            "id": article_id,
            "title": result['title'],
            "category": result['category'],
            "summary": result['summary']
        }), 201
    except Exception as e:
        return jsonify({"error": f"Database error: {str(e)}"}), 500
    finally:
        conn.close()

@app.route('/api/save', methods=['POST'])
def save_article():
    data = request.json
    article_id = data.get('article_id')
    if not article_id:
        return jsonify({"error": "article_id is required"}), 400
        
    conn = get_db_connection()
    try:
        # Check if already saved
        existing = conn.execute('SELECT id FROM saved_articles WHERE article_id = ?', (article_id,)).fetchone()
        if existing:
            success = True
            msg = "Article already saved"
        else:
            conn.execute('INSERT INTO saved_articles (article_id) VALUES (?)', (article_id,))
            conn.commit()
            success = True
            msg = "Article saved successfully"
    except Exception as e:
        success = False
        msg = str(e)
    finally:
        conn.close()
        
    if success:
        return jsonify({"message": msg}), 201
    return jsonify({"error": "Failed to save article"}), 500

@app.route('/api/saved/<int:article_id>', methods=['DELETE'])
def unsave_article(article_id):
    conn = get_db_connection()
    try:
        conn.execute('DELETE FROM saved_articles WHERE article_id = ?', (article_id,))
        conn.commit()
        return jsonify({"message": "Article removed from saved"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()

@app.route('/api/saved', methods=['GET'])
def get_saved_articles():
    conn = get_db_connection()
    articles = conn.execute('''
        SELECT a.id, a.url, a.title, a.domain, a.summary, a.category, a.published_at 
        FROM articles a
        JOIN saved_articles s ON a.id = s.article_id
        ORDER BY s.saved_at DESC
    ''').fetchall()
    conn.close()
    return jsonify([dict(row) for row in articles])

@app.route('/api/fetch-live', methods=['POST'])
def fetch_live_news():
    data = request.json
    domain = data.get('domain', 'all')
    
    from ai.rss_fetcher import fetch_latest_news
    urls = fetch_latest_news(domain=domain, limit_per_feed=2)
    
    if not urls:
         return jsonify({"message": "No live news found for this domain right now."}), 200
         
    engine = get_nlp_engine()
    conn = get_db_connection()
    
    processed_count = 0
    errors = 0
    
    for url in urls:
        # Check if already processed
        existing = conn.execute('SELECT id FROM articles WHERE url = ?', (url,)).fetchone()
        if existing:
            continue
            
        result = engine.process_article(url)
        if result:
            try:
                embedding_bytes = result['embedding'].tobytes() if result['embedding'] is not None else None
                conn.execute('''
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
                processed_count += 1
            except Exception as e:
                errors += 1
                print(f"DB Error saving live article {url}: {e}")
        else:
            errors += 1
            
    conn.close()
    return jsonify({
        "message": f"Live fetch complete. Added {processed_count} new articles.",
        "processed": processed_count,
        "errors": errors
    }), 200

@app.route('/api/chat', methods=['POST'])
def chat_with_article():
    data = request.json
    article_id = data.get('article_id')
    query = data.get('query')
    
    if not article_id or not query:
        return jsonify({"error": "article_id and query are required"}), 400
        
    # Get article content
    conn = get_db_connection()
    article = conn.execute('SELECT content FROM articles WHERE id = ?', (article_id,)).fetchone()
    conn.close()
    
    if not article:
        return jsonify({"error": "Article not found"}), 404
        
    engine = get_nlp_engine()
    answer = engine.question_answer(query, article['content'])
    
    return jsonify({"answer": answer}), 200

@app.route('/api/search', methods=['POST'])
def semantic_search():
    data = request.json
    query = data.get('query')
    if not query:
        return jsonify({"error": "Query is required"}), 400
        
    engine = get_nlp_engine()
    query_embedding = engine.get_embedding(query)
    
    if query_embedding is None:
        return jsonify({"error": "Failed to generate query embedding"}), 500

    # Save search history
    conn = get_db_connection()
    conn.execute('INSERT INTO search_history (query) VALUES (?)', (query,))
    conn.commit()
    
    # Fetch all articles with embeddings
    articles = conn.execute('SELECT id, url, title, domain, summary, category, published_at, embedding FROM articles WHERE embedding IS NOT NULL').fetchall()
    conn.close()
    
    if not articles:
        return jsonify([])

    # Compute cosine similarity
    results = []
    for row in articles:
        article_emb = np.frombuffer(row['embedding'], dtype=np.float32)
        # Cosine similarity
        similarity = np.dot(query_embedding, article_emb) / (np.linalg.norm(query_embedding) * np.linalg.norm(article_emb))
        
        # Only keep reasonably similar articles
        if similarity > 0.3:
             article_dict = dict(row)
             del article_dict['embedding'] # Don't send embedding to frontend
             article_dict['similarity'] = float(similarity)
             results.append(article_dict)
             
    # Sort by similarity descending
    results.sort(key=lambda x: x['similarity'], reverse=True)
    
    # Fallback to lexical search if semantic search yields no results
    if not results:
        conn = get_db_connection()
        lexical_matches = conn.execute(
            'SELECT id, url, title, domain, summary, category, published_at FROM articles WHERE title LIKE ? OR content LIKE ? ORDER BY published_at DESC LIMIT 20',
            (f"%{query}%", f"%{query}%")
        ).fetchall()
        conn.close()
        
        for row in lexical_matches:
            article_dict = dict(row)
            article_dict['similarity'] = 1.0 # arbitrary fallback score
            results.append(article_dict)
            
    # Return top 20
    return jsonify(results[:20])

@app.route('/api/suggest', methods=['GET'])
def get_search_suggestions():
    query = request.args.get('q', '')
    if len(query) < 2:
        return jsonify([])
        
    conn = get_db_connection()
    # Search history for exact matches first
    history_matches = conn.execute(
        'SELECT DISTINCT query FROM search_history WHERE query LIKE ? ORDER BY searched_at DESC LIMIT 3',
        (f"%{query}%",)
    ).fetchall()
    
    # Search article titles for fuzzy matches
    title_matches = conn.execute(
        'SELECT id, title FROM articles WHERE title LIKE ? ORDER BY published_at DESC LIMIT 5',
        (f"%{query}%",)
    ).fetchall()
    
    conn.close()
    
    suggestions = []
    
    # Add history matches as 'history' type suggestions
    for row in history_matches:
        suggestions.append({
            "type": "history",
            "text": row['query']
        })
        
    # Add title matches as 'article' type suggestions
    for row in title_matches:
        suggestions.append({
            "type": "article",
            "id": row['id'],
            "text": row['title']
        })
        
    # Limit total suggestions
    return jsonify(suggestions[:6])

@app.route('/api/articles/<int:article_id>', methods=['DELETE'])
def delete_article(article_id):
    conn = get_db_connection()
    # First, verify article exists
    article = conn.execute('SELECT * FROM articles WHERE id = ?', (article_id,)).fetchone()
    
    if not article:
        conn.close()
        return jsonify({"error": "Article not found"}), 404
        
    try:
        # Delete related saved entries if any exist
        conn.execute('DELETE FROM saved_articles WHERE article_id = ?', (article_id,))
        # Delete the article itself
        conn.execute('DELETE FROM articles WHERE id = ?', (article_id,))
        conn.commit()
        return jsonify({"message": f"Article {article_id} deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()

@app.route('/api/notifications', methods=['GET'])
def get_notifications():
    conn = get_db_connection()
    # Fetch the 5 most recently published/added articles
    articles = conn.execute('SELECT id, url, title, domain, summary, category, published_at FROM articles ORDER BY published_at DESC LIMIT 5').fetchall()
    conn.close()
    return jsonify([dict(row) for row in articles])

@app.route('/api/recommend', methods=['GET'])
def get_recommendations():
    conn = get_db_connection()
    
    # Get recent search queries to build a user profile roughly
    recent_searches = conn.execute('SELECT query FROM search_history ORDER BY searched_at DESC LIMIT 5').fetchall()
    
    if not recent_searches:
        conn.close()
        # Fallback to recent articles if no search history
        return get_articles()
        
    engine = get_nlp_engine()
    
    # Combine recent searches to form a "user intent" embedding
    combined_query = " ".join([row['query'] for row in recent_searches])
    intent_embedding = engine.get_embedding(combined_query)
    
    if intent_embedding is None:
        conn.close()
        return get_articles()
        
    # Find articles matching the intent
    articles = conn.execute('''
        SELECT id, url, title, domain, summary, category, published_at, embedding 
        FROM articles 
        WHERE embedding IS NOT NULL
    ''').fetchall()
    conn.close()
    
    if not articles:
        return jsonify([])

    results = []
    for row in articles:
        article_emb = np.frombuffer(row['embedding'], dtype=np.float32)
        similarity = np.dot(intent_embedding, article_emb) / (np.linalg.norm(intent_embedding) * np.linalg.norm(article_emb))
        
        if similarity > 0.25: # Slightly lower threshold for recommendations
            article_dict = dict(row)
            del article_dict['embedding']
            article_dict['similarity'] = float(similarity)
            results.append(article_dict)
            
    results.sort(key=lambda x: x['similarity'], reverse=True)
    
    if not results:
        return get_articles()
    
    # Return top 10 recommendations
    return jsonify(results[:10])

@app.route('/api/reminders', methods=['GET'])
def get_reminders():
    conn = get_db_connection()
    reminders = conn.execute('''
        SELECT r.id as reminder_id, r.remind_at, a.id as id, a.url, a.title, a.domain, a.summary, a.category, a.published_at 
        FROM reminders r
        JOIN articles a ON r.article_id = a.id
        ORDER BY r.remind_at ASC
    ''').fetchall()
    conn.close()
    return jsonify([dict(row) for row in reminders])

@app.route('/api/reminders', methods=['POST'])
def add_reminder():
    data = request.json
    if not data:
        return jsonify({"error": "No JSON payload provided"}), 400
        
    article_id = data.get('article_id')
    remind_at = data.get('remind_at')
    
    if not article_id or not remind_at:
        return jsonify({"error": "article_id and remind_at are required"}), 400
        
    conn = get_db_connection()
    try:
        # Check if already exists
        existing = conn.execute('SELECT id FROM reminders WHERE article_id = ?', (article_id,)).fetchone()
        if existing:
            # Update the existing reminder time
            conn.execute('UPDATE reminders SET remind_at = ? WHERE article_id = ?', (remind_at, article_id))
            conn.commit()
            msg = "Reminder updated successfully"
        else:
            conn.execute('INSERT INTO reminders (article_id, remind_at) VALUES (?, ?)', (article_id, remind_at))
            conn.commit()
            msg = "Reminder set successfully"
        return jsonify({"message": msg}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()

@app.route('/api/reminders/<int:reminder_id>', methods=['DELETE'])
def delete_reminder(reminder_id):
    conn = get_db_connection()
    try:
        conn.execute('DELETE FROM reminders WHERE id = ?', (reminder_id,))
        conn.commit()
        return jsonify({"message": "Reminder deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()

if __name__ == '__main__':
    app.run(debug=True, port=5000)
