"use client";

import { useState, useCallback, useEffect } from "react";
import {
  Button,
  HStack,
  VStack,
  Label,
  TextField,
  BodyShort,
  ToggleGroup,
  Heading,
  Checkbox,
  CheckboxGroup,
} from "@navikt/ds-react";
import { ArrowsCirclepathIcon, ArrowUndoIcon } from "@navikt/aksel-icons";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { oneDark } from "@codemirror/theme-one-dark";
import { ClientBqBlock } from "@/app/components/ClientBqBlock";

const CM_EXTENSIONS = [json()];

function randomHex() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 6);
}

function makeEventName() {
  return `filtrering-test-${randomHex()}`;
}

type Mode = "data" | "full";

const DEFAULT_DATA_PAYLOAD = JSON.stringify(
  {
    saksbehandler: "Z123456",
    epost: "ola.nordmann@nav.no",
    tlf: "99887766",
    navn: "Ola Nordmann",
    adresse: "0150 Oslo",
    hemmelig: "hemmelig adresse",
    konto: "1234.56.78901",
    orgnr: "123456789",
    skilt: "AB12345",
    fil: "C:\\Users\\ola\\dokument.pdf",
    sesjon: "b2c3d4e5-f6a7-8901-bcde-f12345678901",
    komponent: "skjema-sosialhjelp",
    pageType: "soknad",
    seksjon: "steg-1",
    idfa: "8D8AC610-566D-4EF0-9C22-186B2A5ED793",
    gaid: "38400000-8cf0-11bd-b23e-10b96e40000d",
    device: {
      adid: "38400000-8cf0-11bd-b23e-10b96e40000d",
    },
  },
  null,
  2,
);

// Full-event mode also overrides top-level fields (url, referrer, ...) that
// sporing.js normally auto-populates. Unlisted fields keep their real value.
const DEFAULT_FULL_EVENT_PAYLOAD = JSON.stringify(
  {
    url: "/C:/Users/Admin/Desktop/url.txt",
    referrer: "/C:/Users/Admin/Desktop/referrer.txt",
    data: {
      ...JSON.parse(DEFAULT_DATA_PAYLOAD),
      path: "/C:/Users/Admin/Desktop/path.txt",
      href: "/C:/Users/Admin/Desktop/href.txt",
      lenketekst: "/C:/Users/Admin/Desktop/lenketekst.txt",
      payload: {
        url: "/C:/Users/Admin/Desktop/nested-url.txt",
        referrer: "/C:/Users/Admin/Desktop/nested-referrer.txt",
      },
    },
  },
  null,
  2,
);

const OPT_OUT_HEADER = "x-opt-out-filters";
const OPT_OUT_OPTIONS = ["uuid", "name"] as const;

type SporingPayload = Record<string, unknown>;

type W = Window & {
  sporing?: {
    track: (
      nameOrPayloadFn?:
        | string
        | SporingPayload
        | ((payload: SporingPayload) => SporingPayload),
      data?: SporingPayload,
    ) => void;
  };
};

function makeQueries(
  gcpProject: string,
  websiteId: string,
  eventDataJoinKey: string,
  eventName: string,
) {
  return [
    {
      label: "Finn hendelsen",
      sql: `SELECT
  e.event_name,
  e.url_path,
  e.created_at,
  d.event_parameters
FROM \`${gcpProject}.umami_views.event\` e
JOIN \`${gcpProject}.umami_views.event_data\` d ON e.event_id = d.${eventDataJoinKey}
WHERE e.website_id = '${websiteId}'
  AND e.created_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 1 DAY)
  AND d.created_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 1 DAY)
  AND e.event_name = '${eventName}'
ORDER BY e.created_at DESC LIMIT 1000;`,
    },
  ];
}

export function FiltreringEditor({
  gcpProject,
  websiteId,
  eventDataJoinKey,
}: {
  gcpProject: string;
  websiteId: string;
  eventDataJoinKey: string;
}) {
  const [mode, setMode] = useState<Mode>("data");
  const [rawData, setRawData] = useState(DEFAULT_DATA_PAYLOAD);
  const [rawFull, setRawFull] = useState(DEFAULT_FULL_EVENT_PAYLOAD);
  const [eventName, setEventName] = useState("");
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [optOuts, setOptOuts] = useState<string[]>([]);

  const raw = mode === "data" ? rawData : rawFull;
  const setRaw = mode === "data" ? setRawData : setRawFull;

  useEffect(() => {
    setEventName(makeEventName());
  }, []);

  const fire = useCallback(() => {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      setStatus("error");
      setErrorMsg(`Ugyldig JSON: ${(e as Error).message}`);
      return;
    }
    // sporing.js reads data-opt-out-filters once at load, so we inject the
    // header per call instead. One-shot: the patch removes itself on the next
    // fetch, so it also works if a data-before-send hook delays the send.
    const originalFetch = window.fetch;
    if (optOuts.length > 0) {
      const value = optOuts.join(",");
      window.fetch = (input, init) => {
        window.fetch = originalFetch;
        const headers = new Headers(init?.headers);
        headers.set(OPT_OUT_HEADER, value);
        return originalFetch(input, { ...init, headers });
      };
    }
    try {
      if (mode === "data") {
        (window as W).sporing?.track(eventName, parsed);
      } else {
        (window as W).sporing?.track((autoPayload) => ({
          ...autoPayload,
          name: eventName,
          ...parsed,
        }));
      }
      setStatus("ok");
      setErrorMsg("");
    } catch (e) {
      window.fetch = originalFetch;
      setStatus("error");
      setErrorMsg(`sporing.track feilet: ${(e as Error).message}`);
    }
  }, [raw, eventName, mode, optOuts]);

  return (
    <VStack gap="space-48">
      <section>
        <Heading size="small" level="2" spacing>
          1. Bygg hendelsen
        </Heading>
        <VStack gap="space-16">
          <HStack gap="space-8" align="end" wrap>
            <TextField
              label="event name"
              value={eventName}
              onChange={(e) => {
                setEventName(e.target.value);
                setStatus("idle");
              }}
              size="small"
              style={{ fontFamily: "monospace", width: "30ch" }}
            />
            <Button
              variant="secondary"
              size="small"
              icon={<ArrowsCirclepathIcon aria-hidden />}
              onClick={() => {
                setEventName(makeEventName());
                setStatus("idle");
              }}
            >
              random navn
            </Button>
            <ToggleGroup
              size="small"
              value={mode}
              onChange={(value) => {
                setMode(value as Mode);
                setStatus("idle");
              }}
            >
              <ToggleGroup.Item value="data">kun data-objekt</ToggleGroup.Item>
              <ToggleGroup.Item value="full">
                hele hendelsen (url, referrer, ...)
              </ToggleGroup.Item>
            </ToggleGroup>
          </HStack>

          <CheckboxGroup
            legend="Opt-out-filtre"
            description={
              <>
                Sendes som <code>{OPT_OUT_HEADER}</code>
                {optOuts.length > 0 && (
                  <>
                    : <code>{optOuts.join(",")}</code>
                  </>
                )}
              </>
            }
            size="small"
            value={optOuts}
            onChange={(value: string[]) => {
              setOptOuts(OPT_OUT_OPTIONS.filter((o) => value.includes(o)));
              setStatus("idle");
            }}
          >
            <HStack gap="space-16">
              {OPT_OUT_OPTIONS.map((o) => (
                <Checkbox key={o} value={o}>
                  <code>{o}</code>
                </Checkbox>
              ))}
            </HStack>
          </CheckboxGroup>

          <div>
            <HStack justify="space-between" align="end" gap="space-8" className="mb-2">
              <Label as="p">
                {mode === "data"
                  ? "data-payload (JSON)"
                  : "hendelse-overstyringer (JSON)"}
              </Label>
              <Button
                variant="tertiary"
                size="small"
                data-color="danger"
                icon={<ArrowUndoIcon aria-hidden />}
                onClick={() => {
                  setRaw(mode === "data" ? DEFAULT_DATA_PAYLOAD : DEFAULT_FULL_EVENT_PAYLOAD);
                  setStatus("idle");
                }}
              >
                reset payload
              </Button>
            </HStack>
            <div className="rounded-lg overflow-hidden border border-zinc-700">
              <CodeMirror
                value={raw}
                extensions={CM_EXTENSIONS}
                theme={oneDark}
                onChange={(val) => {
                  setRaw(val);
                  setStatus("idle");
                }}
                basicSetup={{
                  lineNumbers: true,
                  foldGutter: true,
                  highlightActiveLine: true,
                }}
                style={{ fontSize: "13px" }}
              />
            </div>
          </div>
        </VStack>
      </section>

      <section>
        <Heading size="small" level="2" spacing>
          2. Send hendelsen
        </Heading>
        <HStack gap="space-8" align="center" wrap>
          <Button variant="primary" onClick={fire}>
            {mode === "data"
              ? `sporing.track('${eventName}', data)`
              : `sporing.track(p => ({ ...p, name: '${eventName}', ...overrides }))`}
          </Button>
          {status === "ok" && (
            <BodyShort size="small" className="text-green-700 font-mono">
              ✓ hendelse sendt
            </BodyShort>
          )}
          {status === "error" && (
            <BodyShort size="small" className="text-red-700 font-mono">
              {errorMsg}
            </BodyShort>
          )}
        </HStack>
      </section>

      <section>
        <Heading size="small" level="2" spacing>
          3. Verifiser i BigQuery
        </Heading>
        <ClientBqBlock title={null} queries={makeQueries(gcpProject, websiteId, eventDataJoinKey, eventName)} />
      </section>
    </VStack>
  );
}
