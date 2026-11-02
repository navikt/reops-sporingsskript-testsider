import { bqConfig } from "@/lib/bq";
import { FiltreringEditor } from "./FiltreringEditor";
import { Heading, BodyShort } from "@navikt/ds-react";

const { gcpProject, websiteId } = bqConfig;

export default function FiltreringPage() {
  return (
    <div className="space-y-10">
      <div>
        <Heading size="medium" level="1" spacing>Filtreringstest</Heading>
        <BodyShort size="small" className="text-zinc-500">
          Send en hendelse med PII-verdier via{" "}
          <code>sporing.track()</code> og verifiser i BigQuery at feltene er
          filtrert av <code>reops-raw-to-clean</code>. Velg{" "}
          <code>kun data-objekt</code> for å bare styre{" "}
          <code>payload.data</code> (resten settes automatisk av sporing.js),
          eller <code>hele hendelsen</code> for å også overstyre topplevel-felt
          som <code>url</code>, <code>referrer</code> og <code>website</code>{" "}
          — alt du ikke eksplisitt overstyrer beholder sin ekte,
          auto-populerte verdi.
        </BodyShort>
      </div>
      <FiltreringEditor gcpProject={gcpProject} websiteId={websiteId} />
    </div>
  );
}
