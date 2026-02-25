import requests
import json
import time

BASE_URL = 'http://127.0.0.1:5000'

def test_api():
    print("Waiting for server to be responsive...")
    for _ in range(30):
        try:
            requests.get(BASE_URL)
            break
        except requests.exceptions.ConnectionError:
            time.sleep(2)
    else:
        print("Server is not responsive")
        return

    print("Server is up!")

    print("1. Testing empty articles bug fix via Search fallback...")
    res = requests.post(f"{BASE_URL}/api/search", json={"query": "tech"})
    print("Search status:", res.status_code)
    articles = res.json()
    print("Articles found:", len(articles))
    if not articles:
        print("FAILED: No articles found.")
        return
    
    article_id = articles[0]['id']
    print(f"Using article ID {article_id} for reminder test.")

    print("\n2. Testing adding a reminder...")
    res = requests.post(f"{BASE_URL}/api/reminders", json={
        "article_id": article_id, 
        "remind_at": "2026-12-31T12:00:00"
    })
    print("Add reminder status:", res.status_code)
    print("Response:", res.json())

    print("\n3. Testing getting reminders...")
    res = requests.get(f"{BASE_URL}/api/reminders")
    print("Get reminders status:", res.status_code)
    reminders = res.json()
    print(f"Total reminders: {len(reminders)}")
    
    found = False
    reminder_to_delete = None
    for r in reminders:
        if r['id'] == article_id:
            found = True
            reminder_to_delete = r['reminder_id']
            break
            
    if found:
        print("PASSED: Reminder found in GET response.")
    else:
        print("FAILED: Reminder not found.")

    if reminder_to_delete:
        print("\n4. Testing deleting a reminder...")
        res = requests.delete(f"{BASE_URL}/api/reminders/{reminder_to_delete}")
        print("Delete reminder status:", res.status_code)
        print("Response:", res.json())
        
        # Verify it's gone
        res = requests.get(f"{BASE_URL}/api/reminders")
        reminders = res.json()
        if any(r['reminder_id'] == reminder_to_delete for r in reminders):
            print("FAILED: Reminder still exists after deletion.")
        else:
            print("PASSED: Reminder successfully deleted.")

if __name__ == "__main__":
    test_api()
