#!/bin/bash
# Runs the API and the website in one container. When one of them stops, the container stops, and
# the hosting service or Docker starts it again.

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
