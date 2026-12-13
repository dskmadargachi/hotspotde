import { Skeleton } from "@/components/motion";

export default function Loading() {
  return (
    <div className="space-y-5 pt-2" aria-busy="true">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-44" />
      <Skeleton className="h-32" />
      <Skeleton className="h-32" />
    </div>
  );
}
