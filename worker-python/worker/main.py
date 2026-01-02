import os
import time
from redis import Redis

REDIS_URL = os.environ.get("REDIS_URL", "redis://redis:6379/0")
QUEUE_KEY = "jobs:doc_ingest"

def redis_client():
    return Redis.from_url(REDIS_URL, decode_responses=True)

def main():
    r = redis_client()
    print("[worker-python] STARTED")
    print(f"[worker-python] Redis: {REDIS_URL}")
    print(f"[worker-python] Queue: {QUEUE_KEY}")

    while True:
        try:
            item = r.blpop(QUEUE_KEY, timeout=30)
            if item:
                _, payload = item
                print(f"[worker-python] JOB RECEIVED: {payload}")
            else:
                print("[worker-python] waiting for jobs...")
        except Exception as e:
            print(f"[worker-python] ERROR: {e}")
            time.sleep(5)

if __name__ == "__main__":
    main()
