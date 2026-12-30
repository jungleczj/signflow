import { tools } from "../../catalog";
import {
  Trail,
  Related,
  findEntry,
  meta,
  type DetailProps,
} from "../../library";
import { AreaCalculator, SurveyChecklist } from "../field-tools";
import s from "../../editorial.module.css";

export const dynamicParams = false;
export const generateStaticParams = () => tools.map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: DetailProps) {
  return meta("tools", findEntry("tools", (await params).slug));
}

export default async function Page({ params }: DetailProps) {
  const item = findEntry("tools", (await params).slug);
  return (
    <>
      <Trail group="tools" entry={item} />
      <header className={s.heading}>
        <h1>{item.title}</h1>
        <p>{item.description}</p>
      </header>
      {item.slug === "sign-area-calculator" ? (
        <>
          <AreaCalculator />
          <section className={s.notes}>
            <h2>How to calculate sign area</h2>
            <p>
              Multiply width by height in inches, then divide by 144. For a 12
              ft 6 in wide panel that stands 3 ft tall, the calculation is 150 ×
              36 ÷ 144 = 37.5 square feet. Each square foot equals 0.09290304
              square meters.
            </p>
            <p>
              This measures one rectangular face. A city may count spaced
              letters, multiple faces or surrounding trim differently. Confirm
              the measurement method with the local sign office before using the
              result in a permit application or a quote.
            </p>
            <Related
              paths={[
                "/guides/reference-measurements",
                "/solutions/sign-estimating-software",
                "/tools/site-survey-checklist",
              ]}
            />
          </section>
        </>
      ) : (
        <>
          <SurveyChecklist />
          <section className={s.notes}>
            <h2>Before you leave the site</h2>
            <p>
              Check that each photo matches a specific sign location. Write down
              what you could not verify, who will check it and when. Keep
              concepts visual only until you have a measured reference and a
              matching reference line.
            </p>
            <Related
              paths={[
                "/guides/storefront-survey",
                "/solutions/sign-site-survey",
                "/tools/sign-area-calculator",
              ]}
            />
          </section>
        </>
      )}
    </>
  );
}
