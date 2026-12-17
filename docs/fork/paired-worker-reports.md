# Paired worker reports

Backport of [stablyai/orca#60569](https://github.com/stablyai/orca/pull/60569).
Keep it until upstream handles stalled pulls and late replies.

`PeerMailRelay` gives each attempt 90 seconds, including server resolution and
queueing. It signals cancellation to the transport and retries with the existing
backoff. A transport can still finish an expired request. Ignore that response
and let the next pull fetch the unacknowledged report. If only the acknowledgement
was lost, the Run link's saved sequence prevents a second delivery.

The initial name lookup and the removal check each have 15 seconds. The shared
status read in `paired-server-asks-pull.ts` expires after 30 seconds so the next
attempt can start a fresh read.

In v1.4.312, each pull also carries the expected pairing revision. Replies use upstream's verified host ID, with bot identity stripped for shared hosts. The fork's deadline applies to these pulls too.

After merging upstream, run `stalled-peer-mail-pull.test.ts` with the federation
tests. Check that concurrent requests to resume the relay and a late response
leave one `worker_done` at home and an empty queue on the paired server.
