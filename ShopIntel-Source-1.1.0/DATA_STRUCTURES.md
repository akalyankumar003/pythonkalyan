# Data structures used in ShopIntel

| Structure | Implementation | Purpose |
| --- | --- | --- |
| Lists | `core.py` product/cart/order serializers | Ordered product collections, cart rows and historical order items. |
| Dictionaries | `core.py` cart product/quantity lookups and validated fields | Efficient lookup by product ID; settings and specification data. |
| Sets | `intelligence.py` stop words, complaint/preference terms and eligible order IDs | Fast membership checks and unique values. |
| Tuples | `core.py` lifecycle/payment configuration; `seed.py` categories | Fixed allowed values and ordered workflow states. |
| FIFO queue | `core.py` `/orders/process-next` | Database-backed pending orders ordered by creation time and ID; survives restarts. |
| Stack | `core.py` recently viewed products | Most recent product at the top; per-customer bounded history stored in SQLite. |
| Deque | `security.py` sign-in timestamps | Sliding rate-limit window; old attempts removed from the left. |
| Counter | `intelligence.py` review keywords and inventory movement totals | Frequency counts after preprocessing and stock aggregation. |
| NumPy arrays | `intelligence.py` analytics | Mean, median, min/max, standard deviation, revenue and inventory statistics. |
| Pandas DataFrames | `intelligence.py` analytics and reports | Date filters, sales grouping, customer frequency/segments, CSV and JSON generation. |

SQLite is the persistent source of truth. Checkout creates order snapshots and simulated payments while performing conditional stock updates in a transaction. A stock check failure rolls back the whole transaction; an idempotency key makes retries return the original successful order.

FIFO processing claims the oldest persisted pending order with a conditional update. Cancellation before shipping restores stock once, with an audit entry. Product archival preserves order-item names and prices.

Review text is lowercased, tokenized and stripped of stop words before Counter calculates frequencies. Complaint and preference terms are approximate signals and do not establish sentiment or product quality.
