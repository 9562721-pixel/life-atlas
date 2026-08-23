import { createFileRoute } from "@tanstack/react-router";
import { TravelArchiveApp } from "@/components/travel-archive-app";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return <TravelArchiveApp />;
}
