import Link from "next/link";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 block font-mono text-sm tracking-wide text-muted-foreground">
          ● dotty
        </Link>
        {children}
      </div>
    </main>
  );
}
