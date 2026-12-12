import { Image } from "./ui.jsx";
import { Link, useT } from "./i18n.jsx";

export const storyPath = (slug) => `/pages/${encodeURIComponent(slug)}`;

// Картка колекції: у меню та «Інші колекції» внизу історії.
export function StoryCard({ story, className = "story-card", sizes = "(min-width: 900px) 25vw, 50vw" }) {
  const t = useT();
  return (
    <Link to={storyPath(story.slug)} className={className}>
      <Image src={story.image} sizes={sizes} alt="" />
      <strong>{t(story.name)}</strong>
      {story.season && <span>{t(story.season)}</span>}
    </Link>
  );
}
