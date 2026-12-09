# Phase 2 demonstrations

Start the stack, then run the commands from the repository root in a POSIX shell (Git Bash on
Windows).

```sh
docker compose -f infra/docker-compose.yml up --build -d --wait

token() { curl -s -X POST "http://localhost:4000/v1/dev/token?user=${1:-user-1}" \
  | node -pe "JSON.parse(require('fs').readFileSync(0)).token"; }
# The current web build, and a build the BFF has never seen.
FULL=$(node -pe "require('./apps/web/caps-manifest.json').hash" 2>/dev/null \
  || basename apps/bff/caps/*.json .json)
OLD=ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff
screen() { curl -s -H "Authorization: Bearer $(token ${USER_ID:-user-1})" \
  -H "X-SDUI-Caps: ${CAPS:-$FULL}" "http://localhost:4000/v1/screens/home$1"; }
```

`FULL` is the hash in `apps/web/caps-manifest.json` (written by `pnpm build`). With more than one
published manifest and no local build, pick the file in `apps/bff/caps/` by hand.

## 1. A variant flips to 50% and back

```sh
revs() { for i in $(seq 1 20); do USER_ID=user-$i screen | node -pe \
  "JSON.parse(require('fs').readFileSync(0)).rev"; done | sort | uniq -c; }

revs   # 20 home-2
# In apps/bff/content/flags.json set "rollout": { "b": 50 }
revs   # a mix of home-2 and home-2-b; running it again gives the same users the same one
# Set it back to { "b": 0 }
revs   # 20 home-2
```

No restart: the file is read on each request. `docker compose ... logs bff` shows an error line if
the file is invalid, and everyone gets variant `a`.

## 2. An unknown build gets the baseline

```sh
types() { node -pe "Object.values(JSON.parse(require('fs').readFileSync(0)).spec.elements)
  .map(n=>n.type).filter(t=>t.startsWith('OfferCard')).join()"; }
screen | types             # OfferCardV2 cards
CAPS=$OLD screen | types   # the same: the baseline has every component (ADR 029)
```

In development the preview route renders any variant for any caps:
`GET /v1/admin/preview/home?variant=b&caps=<hash>`.

## 3. One failing service degrades only its section

`?fail=offers|profile` and `?lat=offers|profile:<ms>` make the BFF pass `?fail=1` or `?lat=` to
that mock service (development only).

```sh
titles() { node -pe "const e=JSON.parse(require('fs').readFileSync(0)).elements;
  [e.greeting?.props.text, e['offers-empty']?.props.title ?? 'offers shown'].join(' | ')"; }
screen | titles                      # Welcome back, Asha | offers shown
screen "?fail=offers" | titles       # Welcome back, Asha | Offers are unavailable
screen "?lat=profile:3000" | titles  # Welcome back | offers shown   (after 800 ms)
```

Five failures in a row open that section's circuit breaker for 10 s: the service is not called and
the section stays degraded, even for requests without `?fail`. It then tries once and recovers.

Any success resets the count, and the web container's health check renders `/` every 5 s, so send
more than five:

```sh
for i in $(seq 1 15); do screen "?fail=offers" >/dev/null; done
screen | titles          # still unavailable
sleep 11; screen | titles   # offers shown
```

## 4. With the BFF offline, the web app shows the last-good screen

1. Open <http://localhost:3000> and wait for the screen.
2. `docker compose -f infra/docker-compose.yml stop bff`
3. Reload. The same screen appears under "You are seeing a saved copy of this screen."
4. Open a page you have not visited, such as `/profile`: an error with "Try again".
5. `docker compose -f infra/docker-compose.yml start bff`, then press "Try again".

The same flow is automated in `e2e/tests/offline.spec.ts`.

```sh
docker compose -f infra/docker-compose.yml down
```
