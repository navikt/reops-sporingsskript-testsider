import { bqConfig } from "@/lib/bq";
import { FiltreringEditor } from "./FiltreringEditor";
import { Heading, BodyShort } from "@navikt/ds-react";

const { gcpProject, websiteId, eventDataJoinKey } = bqConfig;

export default function FiltreringPage() {
  return (
    <div className="space-y-10">
      <div>
        <Heading size="medium" level="1" spacing>Filtreringstest</Heading>
        <BodyShort size="small" className="text-zinc-500">
          Send PII-verdier og sjekk i BigQuery at{" "}
          <code>reops-raw-to-clean</code> filtrerer dem.
        </BodyShort>
      </div>
      <FiltreringEditor
        gcpProject={gcpProject}
        websiteId={websiteId}
        eventDataJoinKey={eventDataJoinKey}
      />
    </div>
  );
}
