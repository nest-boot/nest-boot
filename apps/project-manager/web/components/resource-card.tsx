import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "./thread-ui/card/index.js";
import type { ReactNode } from "react";

export interface ResourceCardProps {
  title?: ReactNode;
  actions?: ReactNode;
  collapsed?: boolean;
  children: ReactNode;
}

export function ResourceCard({
  title,
  actions,
  collapsed,
  children,
}: ResourceCardProps) {
  return (
    <Card>
      {(title || actions) && (
        <CardHeader>
          {title && (
            <CardTitle>
              <h2>{title}</h2>
            </CardTitle>
          )}
          {actions && <CardAction>{actions}</CardAction>}
        </CardHeader>
      )}
      {!collapsed && <CardContent>{children}</CardContent>}
    </Card>
  );
}
