import os
import time
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

# Simple in-memory cache for parsed release notes
cache = {
    "notes": [],
    "last_updated": None
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def fetch_and_parse_feed():
    try:
        response = requests.get(FEED_URL, timeout=10)
        if response.status_code != 200:
            return None, f"Failed to fetch feed: HTTP {response.status_code}"
        
        # Parse XML
        root = ET.fromstring(response.content)
        
        # Atom feed namespace
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        entries = root.findall('atom:entry', ns)
        
        parsed_notes = []
        
        for entry in entries:
            title_el = entry.find('atom:title', ns)
            updated_el = entry.find('atom:updated', ns)
            content_el = entry.find('atom:content', ns)
            id_el = entry.find('atom:id', ns)
            link_el = entry.find('atom:link', ns)
            
            date = title_el.text if title_el is not None else "Unknown Date"
            updated = updated_el.text if updated_el is not None else ""
            content_html = content_el.text if content_el is not None else ""
            entry_id = id_el.text if id_el is not None else ""
            link = link_el.attrib.get('href', '') if link_el is not None else ''
            
            if not content_html:
                continue
                
            # Parse the HTML content to break down by individual release note item (type + description)
            soup = BeautifulSoup(content_html, 'html.parser')
            
            current_type = None
            current_elements = []
            
            # Sub-entries extractor
            sub_entries = []
            
            # Helper to compile sub-entry
            def add_sub_entry(t, elems):
                if not t or not elems:
                    return
                # Extract simple text for tweet
                raw_text = "".join(el.get_text() for el in elems).strip()
                # Rebuild HTML string for display
                html_str = "".join(str(el) for el in elems).strip()
                
                sub_entries.append({
                    "type": t,
                    "textContent": raw_text,
                    "htmlContent": html_str
                })

            for child in soup.children:
                # If we encounter a tag (like <h3>) indicating a section type
                if child.name == 'h3':
                    add_sub_entry(current_type, current_elements)
                    current_type = child.get_text().strip()
                    current_elements = []
                else:
                    if child.name or (isinstance(child, str) and child.strip()):
                        current_elements.append(child)
            
            # Add the final section of the entry
            add_sub_entry(current_type, current_elements)
            
            # If no sub-entries were parsed but we have content, treat the whole thing as General
            if not sub_entries and content_html.strip():
                sub_entries.append({
                    "type": "General",
                    "textContent": soup.get_text().strip(),
                    "htmlContent": content_html
                })
                
            parsed_notes.append({
                "id": entry_id,
                "date": date,
                "updated": updated,
                "link": link,
                "updates": sub_entries
            })
            
        return parsed_notes, None
    except Exception as e:
        return None, f"Error parsing feed: {str(e)}"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if force_refresh or not cache["notes"]:
        notes, error = fetch_and_parse_feed()
        if error:
            # If we have cached notes, return them with a warning, otherwise return error
            if cache["notes"]:
                return jsonify({
                    "notes": cache["notes"],
                    "warning": error,
                    "cached": True
                })
            return jsonify({"error": error}), 500
        
        cache["notes"] = notes
        cache["last_updated"] = time.time()
        
    return jsonify({
        "notes": cache["notes"],
        "cached": not force_refresh
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
