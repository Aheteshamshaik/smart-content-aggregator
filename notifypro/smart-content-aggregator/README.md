# Smart Content Aggregator with NLP Personalization

This is an AI-powered intelligent web application that content scrapes and uses Natural Language Processing to categorize, summarize, and personalize articles. Built with a Python Flask backend, SQLite, and a vanilla HTML/CSS/JS frontend.

## Features

- **Automated Web Scraping:** Paste any article URL, and the backend extracts title, domain, and main text content using `beautifulsoup4`.
- **Text Summarization:** Uses HuggingFace's DistilBART transformers to generate a concise summary of the scraped content.
- **Zero-Shot Categorization:** Leverages `facebook/bart-large-mnli` to automatically classify the article into predefined topics (Technology, AI, Startups, Jobs, Science, etc.).
- **Semantic Embeddings & Search:** Uses SentenceTransformers (`all-MiniLM-L6-v2`) to turn article content into vector embeddings, enabling meaning-based search rather than keyword search.
- **Personalized Recommendations:** Builds a basic user profile based on recent search intent vector embeddings, and recommends new content using cosine similarity.
- **Modern User Interface:** A stunning, mobile-responsive frontend mimicking a desktop dashboard layout.

## Tech Stack

- **Frontend:** HTML5, CSS3 (variables, grid, flexbox), Vanilla JavaScript
- **Backend:** Python + Flask
- **Database:** SQLite
- **NLP & AI:**
  - `spacy`
  - `transformers` (HuggingFace)
  - `sentence-transformers`
  - `numpy` (for cosine similarity)
- **Scraping:** `requests`, `beautifulsoup4`

## Setup Instructions

### 1. Prerequisites

Ensure you have Python 3.8+ installed on your machine.

### 2. Installation

1. Clone or download this repository.
2. Navigate to the project directory:
   ```bash
   cd smart-content-aggregator
   ```
3. (Optional but recommended) Create and activate a virtual environment:
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```
4. Install the required dependencies:
   ```bash
   pip install -r requirements.txt
   ```

### 3. Model Downloads
The first time you run the application, the NLP engine will automatically download the necessary HuggingFace models. This may take a few minutes depending on your internet connection (approx 2GB total).
Additionally, the `spacy` model might download automatically, or you can run:
```bash
python -m spacy download en_core_web_sm
```

### 4. Running the Application

1. Start the Flask server:
   ```bash
   python app.py
   ```
   *The SQLite database will automatically initialize itself on first run.*
2. Open your web browser and navigate to `http://127.0.0.1:5000`

## AI Architecture Pipeline Explanation

1. **Scraper (`requests` + `BeautifulSoup`)**: Extracts paragraphs, strips out scripts and styling, and returns the core text.
2. **NLP Module (`ai/nlp_engine.py`)**:
   - The article text is passed through the `summarization` pipeline to quickly extract key points, mitigating max-length limits of subsequent models.
   - The summary and text snippet are passed to the `zero-shot-classification` pipeline to assign the most relevant domain label.
   - A document embedding is generated using a `SentenceTransformer` model to create a compact, dense numerical representation of the meaning of the article.
3. **Database (`database/db.py`)**: All this extracted intelligence (including the actual SQLite byte-array embedding) is stored alongside the article metadata.
4. **API Endpoints (`app.py`)**: Flask serves this data and calculates `numpy` cosine similarities on-the-fly when semantic search or user recommendations are executed.
