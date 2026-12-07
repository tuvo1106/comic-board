import { BoardView } from "@/components/board/BoardView";

// Statically prerendered, a hard load of `/?<filters>` left every later
// search-only navigation on this page silently dropped (Next 16, production
// builds only). Rendering per request avoids it. See ENGINEERING_NOTES.md.
export const dynamic = "force-dynamic";

export default function HomePage() {
  // Chrome and the Suspense boundary live in this group's layout.
  return <BoardView />;
}
