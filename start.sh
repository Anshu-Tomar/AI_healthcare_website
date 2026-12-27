#!/bin/bash
# Runs the API and the website in one container. When one of them stops, the container stops, and
# the hosting service or Docker starts it again.

# Railway tells us its address. On every other server, set SITE_URL and REAL_IP_HEADER yourself.
if [ "$RAILWAY_PUBLIC_DOMAIN" ]; then
  export SITE_URL="${SITE_URL:-https://$RAILWAY_PUBLIC_DOMAIN}"
  export REAL_IP_HEADER="${REAL_IP_HEADER:-X-Real-IP}"
fi

python -m app.cli start &
api=$!
WAIT_FOR_API=1 node website/server/server.mjs &
website=$!

# The container gets TERM before an update. The open pages still need the API, so it stops last.
trap 'kill $website; wait $website' TERM
wait -n
result=$?
kill $website $api 2> /dev/null
wait
exit $result
