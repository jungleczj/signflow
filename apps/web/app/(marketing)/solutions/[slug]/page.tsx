import { collections } from "../../catalog";
import { comparisonHub, comparisonPages, comparisons } from "../../comparisons";
import { ComparisonIndex, ComparisonPage } from "../../compare";
import { Story, findEntry, meta, type DetailProps } from "../../library";

export const dynamicParams = false;
export const generateStaticParams = () =>
  [...collections.solutions.entries, ...comparisonPages].map(({ slug }) => ({
    slug,
  }));
export async function generateMetadata({ params }: DetailProps) {
  const { slug } = await params;
  if (slug === comparisonHub.slug) return meta("solutions", comparisonHub);
  const comparison = comparisons.find((row) => row.slug === slug);
  if (comparison) {
    const title = comparison.title + " | " + comparison.focus;
    return {
      ...meta("solutions", { ...comparison, title }),
      title: { absolute: title },
    };
  }
  return meta("solutions", findEntry("solutions", slug));
}
export default async function Page({ params }: DetailProps) {
  const { slug } = await params;
  if (slug === comparisonHub.slug) return <ComparisonIndex />;
  const comparison = comparisons.find((row) => row.slug === slug);
  if (comparison) return <ComparisonPage entry={comparison} />;
  return <Story group="solutions" slug={slug} />;
}
