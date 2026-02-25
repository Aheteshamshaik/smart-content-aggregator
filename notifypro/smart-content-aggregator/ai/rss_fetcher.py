import feedparser
import sys
import os

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

# Define reliable RSS feeds mapped to our domains
RSS_FEEDS = {
    "Technology": [
        "https://techcrunch.com/feed/",
        "https://www.wired.com/feed/category/gear/latest/rss",
        "https://www.theverge.com/tech/rss/index.xml"
    ],
    "AI & ML": [
        "https://www.artificialintelligence-news.com/feed/",
        "https://engineering.fb.com/category/ai-research/feed/",
        "https://blogs.nvidia.com/feed/"
    ],
    "Startups": [
        "https://techcrunch.com/category/startups/feed/",
        "https://www.entrepreneur.com/latest.rss"
    ],
    "Science": [
        "https://www.nature.com/nature.rss",
        "https://www.sciencemag.org/rss/news_current.xml"
    ],
    "Business": [
        "https://feeds.a.dj.com/rss/WSJcomUSBusiness.xml",
        "https://search.cnbc.com/rs/search/combinedcms/view.xml?id=10001147"
    ],
    "weather":[
        "https://weatherapi-com.p.rapidapi.com/timezone.json \
	x-rapidapi-host:weatherapi-com.p.rapidapi.com"
    ]
}

def fetch_latest_news(domain="all", limit_per_feed=3):
    """Fetches real-time RSS links for a given domain."""
    print(f"Fetching live news for domain: {domain}")
    
    urls_to_scrape = []
    
    if domain.lower() == "all":
        feeds_to_check = [url for feed_list in RSS_FEEDS.values() for url in feed_list]
    elif domain in RSS_FEEDS:
        feeds_to_check = RSS_FEEDS[domain]
    else:
        import urllib.parse
        safe_domain = urllib.parse.quote(domain)
        print(f"No specific RSS feed found for '{domain}'. Fetching from Google News.")
        feeds_to_check = [f"https://news.google.com/rss/search?q={safe_domain}+news&hl=en-US&gl=US&ceid=US:en"]

    for feed_url in feeds_to_check:
        try:
            feed = feedparser.parse(feed_url)
            for entry in feed.entries[:limit_per_feed]:
                if hasattr(entry, 'link'):
                    urls_to_scrape.append(entry.link)
        except Exception as e:
            print(f"Error parsing feed {feed_url}: {e}")

    return urls_to_scrape
