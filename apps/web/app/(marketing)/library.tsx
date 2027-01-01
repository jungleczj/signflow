import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  guideTopics,
  collections,
  groups,
  origin,
  type Collection,
} from "./catalog";
import type { Article } from "./content";
import { comparisonPages } from "./comparisons";
import s from "./editorial.module.css";

const covers = {
  fascia: [
    "northline-day.webp",
    "Bronze letters on a rounded stone storefront",
  ],
  dusk: ["gallery-lit.webp", "Illuminated channel letters at dusk"],
  daylight: ["gallery-day.webp", "Spaced letters above the front windows"],
  survey: ["gallery-site-day.webp", "Blank fascia above a glazed storefront"],
  material: ["bronze-sample.webp", "A bronze letter sample beside a drawing"],
  shop: ["signflow-day.webp", "SignFlow lettering above the entrance"],
  elevation: ["letter-section.svg", "Section drawing of a channel letter"],
};
const illustrations: Record<string, keyof typeof covers> = {
  compare: "shop",
  "signflow-vs-vuely": "dusk",
  "signflow-vs-shopvox": "daylight",
  "signflow-vs-corebridge": "fascia",
  "signflow-vs-signtracker": "survey",
  "signflow-vs-signagent": "shop",
  "signflow-vs-cyrious-control": "material",
  "sign-business-leads": "fascia",
  "sign-shop-software": "shop",
  "sign-site-survey": "survey",
  "sign-mockup-software": "dusk",
  "sign-estimating-software": "material",
  "sign-proposal-software": "daylight",
  "permit-signals": "fascia",
  "storefront-survey": "survey",
  "present-sign-mockups": "dusk",
  "verify-tenant-suite": "daylight",
  "storefront-photos": "shop",
  "reference-measurements": "elevation",
  "estimate-sign-costs": "material",
  "sign-quote-scope": "fascia",
  "proposal-revisions": "daylight",
  "production-handoff": "elevation",
  "ai-sign-proof-review": "dusk",
  "sign-shop-software-trial": "shop",
  "remote-sign-estimate": "survey",
  "sign-quote-turnaround": "material",
  "sign-design-rework": "fascia",
  "multisite-sign-rollout": "daylight",
  "landlord-sign-approval": "shop",
  "sign-permit-review": "daylight",
  "sign-area-for-permits": "elevation",
  "sign-installation-estimate": "survey",
  "sign-letter-visibility": "shop",
  "channel-letter-quote": "elevation",
  "illuminated-sign-review": "dusk",
  "freestanding-sign-bids": "material",
  "tenant-panel-replacement": "survey",
  "vinyl-or-screen-printing": "material",
  "digital-sign-scope": "dusk",
  "room-sign-schedule": "elevation",
  "mixed-use-wayfinding": "fascia",
  "sign-proposal-template": "daylight",
  "sign-area-calculator": "elevation",
  "site-survey-checklist": "survey",
};
function cover(slug: string) {
  const [file, alt] = covers[illustrations[slug] ?? "daylight"];
  return { src: "/landing/assets/" + file, alt };
}
export function Picture({
  slug,
  priority = false,
  sizes = "(max-width: 740px) 95vw, (max-width: 1180px) 45vw, 560px",
}: {
  slug: string;
  priority?: boolean;
  sizes?: string;
}) {
  const { src, alt } = cover(slug);
  return (
    <div className={s.photo}>
      <Image src={src} alt={alt} fill priority={priority} sizes={sizes} />
    </div>
  );
}
type Entry = { title: string; description: string; slug: string };
export type DetailProps = { params: Promise<{ slug: string }> };
export function findEntry<C extends Collection>(group: C, slug: string) {
  return (
    collections[group].entries.find((item) => item.slug === slug) ?? notFound()
  );
}
export function meta(group: Collection, entry?: Entry): Metadata {
  const { title, description } = entry ?? collections[group];
  const url = origin + "/" + group + (entry ? "/" + entry.slug : "");
  const image = cover(entry?.slug ?? collections[group].entries[0]!.slug);
  const images = [
    {
      url:
        origin +
        (image.src.endsWith(".svg")
          ? "/landing/assets/gallery-day.webp"
          : image.src),
      alt: image.src.endsWith(".svg")
        ? "Dimensional storefront letters"
        : image.alt,
    },
  ];
  return {
    title,
    description,
    alternates: {
      canonical: url,
      types: { "application/rss+xml": origin + "/guides/feed.xml" },
    },
    robots: { index: true, follow: true, "max-image-preview": "large" },
    openGraph: {
      type: group === "guides" && entry ? "article" : "website",
      siteName: "SignFlow",
      locale: "en_US",
      title,
      description,
      url,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
export function Trail({
  group,
  entry,
  parent,
  list,
}: {
  group: Collection;
  entry?: Entry;
  parent?: Entry;
  list?: Entry[];
}) {
  const section = collections[group];
  const path = "/" + group;
  const items = [
    { name: "SignFlow", item: origin + "/" },
    { name: section.label, item: origin + path },
  ];
  const graph: object[] = [];
  if (parent)
    items.push({ name: parent.title, item: origin + path + "/" + parent.slug });
  if (entry) {
    const url = origin + path + "/" + entry.slug;
    items.push({ name: entry.title, item: url });

    if (group === "guides")
      graph.push({
        "@type": "Article",
        headline: entry.title,
        description: entry.description,
        mainEntityOfPage: url,
        image: origin + cover(entry.slug).src,
        author: {
          "@type": "Organization",
          name: "SignFlow",
          url: origin + "/",
        },
      });
  }
  if (list || !entry) {
    graph.push({
      "@type": "ItemList",
      itemListElement: (list ?? section.entries).map((row, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: row.title,
        url: origin + path + "/" + row.slug,
      })),
    });
  }
  graph.unshift({
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      ...item,
    })),
  });
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": graph,
          }).replaceAll("<", "\\u003c"),
        }}
      />
      <nav aria-label="Breadcrumb" className={s.trail}>
        <Link href="/" prefetch={false}>
          Home
        </Link>{" "}
        <span aria-hidden> / </span>
        {entry ? <a href={path}>{section.label}</a> : section.label}
        {parent && (
          <>
            <span aria-hidden> / </span>
            <a href={path + "/" + parent.slug}>Compare</a>
          </>
        )}
      </nav>
    </>
  );
}

export function Library({ group }: { group: Collection }) {
  const section = collections[group];
  return (
    <>
      <Trail group={group} />
      <div className={s.heading}>
        <h1>{section.title}</h1>
        <p>{section.description}</p>
      </div>
      {group === "guides" ? (
        <>
          <nav aria-label="Guide topics" className={s.topics}>
            {guideTopics.map(({ id, label }) => (
              <a key={id} href={"#" + id}>
                {label}
              </a>
            ))}
          </nav>
          {guideTopics.map(({ id, label, slugs }, i) => (
            <section className={s.group} id={id} key={id}>
              <div>
                <Picture slug={slugs[0]!} priority={i === 0} />
                <h2>{label}</h2>
              </div>
              <div>
                {slugs.map((slug) => {
                  const guide = collections.guides.entries.find(
                    (entry) => entry.slug === slug,
                  );
                  return (
                    guide && (
                      <a key={slug} href={"/guides/" + slug}>
                        <h3>
                          {guide.title} <span aria-hidden>↗</span>
                        </h3>
                        <p>{guide.description}</p>
                      </a>
                    )
                  );
                })}
              </div>
            </section>
          ))}
        </>
      ) : (
        <section className={s.index} aria-label={section.label}>
          {section.entries.map((row, i) => (
            <a key={row.slug} className={s.card} href={`/${group}/${row.slug}`}>
              <Picture slug={row.slug} priority={i < 2} />
              <div>
                <h2>{row.title}</h2>
                <p>{row.description}</p>
                <span className={s.textLink}>
                  {group === "tools" ? "Open tool" : "Explore solution"}{" "}
                  <span aria-hidden>→</span>
                </span>
              </div>
            </a>
          ))}
        </section>
      )}
    </>
  );
}
const titles = new Map<string, string>(
  groups.flatMap((group) =>
    collections[group].entries.map(
      (row) => [`/${group}/${row.slug}`, row.title] as const,
    ),
  ),
);
for (const row of comparisonPages)
  titles.set("/solutions/" + row.slug, row.title);
export function Related({ paths }: { paths: string[] }) {
  return (
    <aside aria-label="Related resources" className={s.related}>
      <h2>Related resources</h2>
      {paths.map((path) => (
        <a key={path} href={path}>
          {titles.get(path)} <span aria-hidden>↗</span>
        </a>
      ))}
    </aside>
  );
}
export function Story({
  group,
  slug,
}: {
  group: "solutions" | "guides";
  slug: string;
}) {
  const entry: Article =
    collections[group].entries.find((row) => row.slug === slug) ?? notFound();
  const tool = entry.related.find((path) => path.startsWith("/tools/"));
  return (
    <article>
      <Trail group={group} entry={entry} />
      <header className={s.hero}>
        <div>
          <h1>{entry.title}</h1>
          <p>{entry.intro}</p>
          {group === "solutions" ? (
            <div className={s.actions}>
              <a
                className={s.button}
                href={
                  slug === "sign-business-leads"
                    ? "/opportunities"
                    : "/free-trial"
                }
              >
                {slug === "sign-business-leads"
                  ? "Explore opportunities"
                  : "Free trial"}{" "}
                <span aria-hidden>↗</span>
              </a>
              <Link href="/#pricing" prefetch={false} className={s.textLink}>
                See pricing
              </Link>
            </div>
          ) : (
            <div className={s.byline}>
              By SignFlow
              {tool && (
                <a className={s.textLink} href={tool}>
                  {titles.get(tool)} <span aria-hidden>→</span>
                </a>
              )}
            </div>
          )}
        </div>
        <Picture slug={slug} priority />
      </header>
      <div className={s.reading}>
        <nav aria-label="On this page">
          <strong>On this page</strong>
          {entry.sections.map(({ heading }, i) => (
            <a key={heading} href={"#part-" + (i + 1)}>
              {heading}
            </a>
          ))}
        </nav>
        <div>
          {entry.sections.map(({ heading, body, bullets }, i) => (
            <section key={heading} id={"part-" + (i + 1)}>
              <h2>{heading}</h2>
              {body.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {bullets && (
                <ul>
                  {bullets.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          <Related paths={entry.related} />
        </div>
      </div>
    </article>
  );
}
