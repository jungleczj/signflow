import { comparisonHub, comparisonHubPath, comparisons } from "./comparisons";
import { Picture, Related, Trail } from "./library";
import s from "./editorial.module.css";
import c from "./compare.module.css";

export function ComparisonIndex() {
  return (
    <>
      <Trail group="solutions" entry={comparisonHub} list={comparisons} />
      <header className={s.heading}>
        <h1>{comparisonHub.title}</h1>
        <p>
          Pick the job that takes the most time in your shop. Each comparison
          includes a sample order you can run through both products.
        </p>
      </header>
      <section aria-label="Software comparisons" className={c.directory}>
        {comparisons.map((entry, i) => (
          <a href={"/solutions/" + entry.slug} key={entry.slug}>
            <Picture
              slug={entry.slug}
              priority={i < 2}
              sizes="(max-width: 740px) 84px, 154px"
            />
            <div>
              <span className={c.focus}>{entry.focus}</span>
              <h2>{entry.title}</h2>
            </div>
            <p>{entry.exercise}</p>
            <span aria-hidden className={c.arrow}>
              →
            </span>
          </a>
        ))}
      </section>
      <Related
        paths={[
          "/guides/sign-shop-software-trial",
          "/solutions/sign-shop-software",
          "/tools/site-survey-checklist",
        ]}
      />
    </>
  );
}

export function ComparisonPage({
  entry,
}: {
  entry: (typeof comparisons)[number];
}) {
  return (
    <article>
      <Trail group="solutions" entry={entry} parent={comparisonHub} />
      <header className={s.hero}>
        <div>
          <span className={c.focus}>{entry.focus}</span>
          <h1>{entry.title}</h1>
          <p>{entry.recommendation}</p>
          <div className={s.actions}>
            <a className={s.button} href="/free-trial">
              Try SignFlow <span aria-hidden>↗</span>
            </a>
            <a className={s.textLink} href="#part-1">
              Compare workflows <span aria-hidden>↓</span>
            </a>
          </div>
        </div>
        <Picture slug={entry.slug} priority />
      </header>
      <section className={c.comparison} id="part-1">
        <table aria-label={entry.title + " workflows"}>
          <thead>
            <tr>
              <th scope="col">Workflow</th>
              <th scope="col">SignFlow</th>
              <th scope="col">{entry.brand}</th>
            </tr>
          </thead>
          <tbody>
            {entry.rows.map(([task, signflow, vendor]) => (
              <tr key={task}>
                <th scope="row">{task}</th>
                <td>
                  <strong aria-hidden>SignFlow</strong>
                  {signflow}
                </td>
                <td>
                  <strong aria-hidden>{entry.brand}</strong>
                  {vendor}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={c.source}>
          Published by SignFlow. We reviewed the{" "}
          <a href={entry.source} rel="noreferrer">
            {entry.brand} product information
          </a>{" "}
          on <time dateTime="2027-01-01">January 1, 2027</time>. Confirm plan
          details with each vendor.
        </p>
      </section>
      <section className={c.demo}>
        <div>
          <span className={c.focus}>Try this in both demos</span>
          <h2>{entry.exercise}</h2>
        </div>
        <div>
          <ol>
            {entry.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>{entry.decision}</p>
          <div className={s.actions}>
            <a className={s.button} href="/free-trial">
              Start a free trial <span aria-hidden>↗</span>
            </a>
            <a className={s.textLink} href={comparisonHubPath}>
              All comparisons <span aria-hidden>→</span>
            </a>
          </div>
        </div>
      </section>
      <Related paths={entry.related} />
    </article>
  );
}
