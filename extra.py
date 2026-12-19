from history import *


def supplement(data, callback):
    days = sorted(data["prices"]["sh000016"], reverse=True)
    missing = [d for d in days if d not in data["history"]["159919"]]
    with cf.ThreadPoolExecutor(3) as pool:
        for i in range(0, len(missing), 120):
            batch = {}
            for j in range(i, min(i + 120, len(missing)), 6):
                chunk = missing[j : j + 6]
                list(pool.map(daily, [("sz", d) for d in chunk]))
                for d in chunk:
                    path = ROOT / ("sz" + d)
                    if path.exists():
                        batch[d] = json.loads(path.read_text())
                if not any(d in batch for d in chunk):
                    break
            if not batch:
                break
            callback(batch)
