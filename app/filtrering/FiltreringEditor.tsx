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
} from "@navikt/ds-react";
import { ArrowsCirclepathIcon } from "@navikt/aksel-icons";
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

// Full-event mode overrides top-level payload fields (url, referrer, ...) in
// addition to `data` — these are normally auto-populated by sporing.js from
// window.location/document.referrer and can't be reached from data-only mode.
// Anything left out here still gets its real, auto-populated value (see
// sporing.track(p => ({...p, ...overrides})) below) — this only overrides
// what you explicitly list.
const DEFAULT_FULL_EVENT_PAYLOAD = JSON.stringify(
  {
    url: "/C:/Users/Admin/Desktop/url.txt",
    referrer: "/C:/Users/Admin/Desktop/referrer.txt",
    data: {
      path: "/C:/Users/Admin/Desktop/path.txt",
      href: "/C:/Users/Admin/Desktop/href.txt",
      destinasjon: "/C:/Users/Admin/Desktop/destinasjon.txt",
      url: "/C:/Users/Admin/Desktop/url.txt",
      link: "/C:/Users/Admin/Desktop/link.txt",
      pathname: "/C:/Users/Admin/Desktop/pathname.txt",
      linkText: "/C:/Users/Admin/Desktop/linkText.txt",
      destination: "/C:/Users/Admin/Desktop/destination.txt",
      url_path: "/C:/Users/Admin/Desktop/url_path.txt",
      fra: "/C:/Users/Admin/Desktop/fra.txt",
      lenketekst: "/C:/Users/Admin/Desktop/lenketekst.txt",
      lenkesti: "/C:/Users/Admin/Desktop/lenkesti.txt",
      newLocation: "/C:/Users/Admin/Desktop/newLocation.txt",
      prevLocation: "/C:/Users/Admin/Desktop/prevLocation.txt",
      payload: {
        url: "/C:/Users/Admin/Desktop/nested-url.txt",
        referrer: "/C:/Users/Admin/Desktop/nested-referrer.txt",
      },
    },
  },
  null,
  2,
);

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

function makeQueries(gcpProject: string, websiteId: string, eventName: string) {
  return [
    {
      label: "Finn hendelsen",
      sql: `SELECT
  e.event_name,
  e.url_path,
  e.created_at,
  d.event_parameters
FROM \`${gcpProject}.umami_views.event\` e
JOIN \`${gcpProject}.umami_views.event_data\` d ON e.event_id = d.event_id
WHERE e.website_id = '${websiteId}'
  AND e.created_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 1 DAY)
  AND e.event_name = '${eventName}'
ORDER BY e.created_at DESC LIMIT 1000;`,
    },
  ];
}

export function FiltreringEditor({
  gcpProject,
  websiteId,
}: {
  gcpProject: string;
  websiteId: string;
}) {
  const [mode, setMode] = useState<Mode>("data");
  const [rawData, setRawData] = useState(DEFAULT_DATA_PAYLOAD);
  const [rawFull, setRawFull] = useState(DEFAULT_FULL_EVENT_PAYLOAD);
  const [eventName, setEventName] = useState("");
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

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
    try {
      if (mode === "data") {
        (window as W).sporing?.track(eventName, parsed);
      } else {
        // Function form: sporing.js calls this with the real, auto-populated
        // payload (website, hostname, screen, language, title, url, referrer,
        // ...) — we merge our overrides on top, so anything not explicitly
        // listed in the editor JSON keeps its real value instead of having
        // to be reconstructed by hand.
        (window as W).sporing?.track((autoPayload) => ({
          ...autoPayload,
          name: eventName,
          ...parsed,
        }));
      }
      setStatus("ok");
      setErrorMsg("");
    } catch (e) {
      setStatus("error");
      setErrorMsg(`sporing.track feilet: ${(e as Error).message}`);
    }
  }, [raw, eventName, mode]);

  return (
    <VStack gap="space-16">
      <section>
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
      </section>

      <section>
        <Label as="p" spacing>
          {mode === "data"
            ? "data-payload (JSON)"
            : "hendelse-overstyringer (JSON) — feltene her overstyrer det sporing.js ellers ville satt automatisk (website, url, referrer, hostname, ...)"}
        </Label>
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
      </section>

      <HStack gap="space-8" align="center" wrap>
        <Button variant="primary" onClick={fire}>
          {mode === "data"
            ? `sporing.track('${eventName}', data)`
            : `sporing.track(p => ({ ...p, name: '${eventName}', ...overrides }))`}
        </Button>
        <Button
          variant="tertiary"
          data-color="neutral"
          onClick={() => {
            setRaw(mode === "data" ? DEFAULT_DATA_PAYLOAD : DEFAULT_FULL_EVENT_PAYLOAD);
            setStatus("idle");
          }}
        >
          reset payload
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

      <ClientBqBlock
        title="Verifiser filtrering i BigQuery"
        queries={makeQueries(gcpProject, websiteId, eventName)}
      />
    </VStack>
  );
}
