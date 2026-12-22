import Link from "next/link";
import { buttonClass } from "@/features/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto grid max-w-md flex-1 content-center justify-items-start gap-4 px-6 py-20">
      <h1 className="text-2xl">There is nothing here</h1>
      <p className="text-soft">The invoice may belong to a demo copy that has expired. Your own copy has a fresh set.</p>
      <Link href="/" className={buttonClass("primary")}>
        Go to the inbox
      </Link>
    </div>
  );
}
