"""Measure the read-only catalog endpoint on an active CodeArena environment."""
from concurrent.futures import ThreadPoolExecutor
from math import ceil
import argparse
import os
from time import perf_counter
from urllib.request import urlopen

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--requests", type=int, default=80)
    parser.add_argument("--concurrency", type=int, default=8)
    args = parser.parse_args()
    if args.requests < 1 or args.concurrency < 1:
        parser.error("requests and concurrency must be positive")
    endpoint = os.getenv("ARENA_BASE_URL", "http://localhost:3000").rstrip("/") + "/api/v1/problems?size=12"
    def hit(_):
        start = perf_counter()
        with urlopen(endpoint, timeout=10) as response:
            if response.status != 200:
                raise RuntimeError(f"Unexpected HTTP status {response.status}")
            response.read()
        return (perf_counter() - start) * 1000
    for i in range(12):
        hit(i)
    start = perf_counter()
    with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
        readings = sorted(pool.map(hit, range(args.requests)))
    elapsed = perf_counter() - start
    for percentile in (50,95,99):
        print(f"p{percentile} {readings[ceil(len(readings)*percentile/100)-1]:.2f} ms")
    print(f"{args.requests} successful responses, {args.concurrency} threads, {args.requests/elapsed:.2f} requests/s")

if __name__ == "__main__":
    main()
