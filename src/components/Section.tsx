import type { ReactNode } from "react";

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-12">
    <h2 className="heading-5 text-base">{title}</h2>
    {children}
  </section>
);
