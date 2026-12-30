import { collections } from "../../catalog";
import { Story, findEntry, meta, type DetailProps } from "../../library";

export const dynamicParams = false;
export const generateStaticParams = () =>
  collections.guides.entries.map(({ slug }) => ({ slug }));
export async function generateMetadata({ params }: DetailProps) {
  return meta("guides", findEntry("guides", (await params).slug));
}
export default async function Page({ params }: DetailProps) {
  return <Story group="guides" slug={(await params).slug} />;
}
