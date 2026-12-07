import * as React from "react";
import { createRoot } from "react-dom/client";
import { OpportunityCards } from "../../apps/web/app/opportunities/opportunity-cards";
import { opportunitiesToCsv } from "../../apps/web/app/opportunities/opportunity-export";
import {
  opportunityTestRecord,
  withTestContact,
} from "../../apps/web/app/opportunities/opportunity.test-fixture";
import styles from "../../apps/web/app/opportunities/discovery-workspace.module.css";
import "../../apps/web/app/globals.css";
const first = withTestContact(opportunityTestRecord("fixture"));
const second = withTestContact(opportunityTestRecord("long"));
const records = [
  first,
  {
    ...second,
    businessName:
      "Synthetic example with long business and contact information",
    contacts: second.contacts!.map((c) => ({
      ...c,
      businessName:
        "Synthetic example with long business and contact information",
      email: "long-address-for-responsive-layout-review@business-example.com",
    })),
  },
  opportunityTestRecord("missing"),
];
function Preview() {
  const [selected, setSelected] = React.useState<string>();
  const [saved, setSaved] = React.useState(new Set<string>());
  const [map, setMap] = React.useState(false);
  const [restricted, setRestricted] = React.useState(false);
  return (
    <main
      className={styles.workspace}
      style={{ padding: 24, maxWidth: 1200, margin: "auto" }}
    >
      <h1>Contact list review</h1>
      <p>
        Synthetic test records · No authentication or business API simulated
      </p>
      <button onClick={() => setMap(!map)}>Toggle map cards</button>{" "}
      <button onClick={() => setRestricted(!restricted)}>
        Toggle restricted access
      </button>{" "}
      <button
        onClick={() => {
          const anchor = document.createElement("a");
          const url = URL.createObjectURL(
            new Blob([opportunitiesToCsv(records)]),
          );
          anchor.href = url;
          anchor.download = "synthetic-opportunities.csv";
          anchor.click();
          URL.revokeObjectURL(url);
        }}
      >
        Export fixture CSV
      </button>
      <div className={`${styles.layout} list-view`} style={{ marginTop: 16 }}>
        <OpportunityCards
          records={records}
          selectedId={selected}
          savedIds={saved}
          onSelect={setSelected}
          onSave={(id) =>
            setSaved(
              (current) =>
                new Set(
                  current.has(id)
                    ? [...current].filter((x) => x !== id)
                    : [...current, id],
                ),
            )
          }
          showContactDetails={!map}
          contactAccess={restricted ? "RESTRICTED" : "AVAILABLE"}
        />
      </div>
      <p role="status">Selected: {selected ?? "none"}</p>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Preview />);
