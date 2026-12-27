"use client";

import { tv } from "tailwind-variants";
import type * as React from "react";

const tableContainerVariants = tv({ base: "relative w-full overflow-x-auto" });
const tableVariants = tv({ base: "w-full caption-bottom text-sm" });
const tableHeaderVariants = tv({ base: "[&_tr]:border-b" });
const tableBodyVariants = tv({ base: "[&_tr:last-child]:border-0" });
const tableFooterVariants = tv({
  base: "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
});
const tableRowVariants = tv({
  base: "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
});
const tableHeadVariants = tv({
  base: "h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0",
});
const tableCellVariants = tv({
  base: "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
});
const tableCaptionVariants = tv({ base: "mt-4 text-sm text-muted-foreground" });

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div className={tableContainerVariants()} data-slot="table-container">
      <table
        className={tableVariants({ className })}
        data-slot="table"
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      className={tableHeaderVariants({ className })}
      data-slot="table-header"
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      className={tableBodyVariants({ className })}
      data-slot="table-body"
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      className={tableFooterVariants({ className })}
      data-slot="table-footer"
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      className={tableRowVariants({ className })}
      data-slot="table-row"
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      className={tableHeadVariants({ className })}
      data-slot="table-head"
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      className={tableCellVariants({ className })}
      data-slot="table-cell"
      {...props}
    />
  );
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      className={tableCaptionVariants({ className })}
      data-slot="table-caption"
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
};
