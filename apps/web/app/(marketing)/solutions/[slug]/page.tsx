import { collections } from "../../catalog";
import { Story, findEntry, meta, type DetailProps } from "../../library";

export const dynamicParams = false;
export const generateStaticParams = () =>
  collections.solutions.entries.map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: DetailProps) {
  return meta("solutions", findEntry("solutions", (await params).slug));
}
export default async function Page({ params }: DetailProps) {
  return <Story group="solutions" slug={(await params).slug} />;
}
