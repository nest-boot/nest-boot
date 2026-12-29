import { CircleUserRound, UsersRound } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/thread-ui/avatar/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import { dropdownItemVariants } from "@/components/thread-ui/common/index.js";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { Label } from "@/components/thread-ui/label/index.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/thread-ui/popover/index.js";
import {
  PropertyChip,
  PropertySelect,
} from "@/components/thread-ui/property-list/index.js";
import {
  useActiveWorkspaceMembers,
  useWorkspaceMemberAvatar,
} from "../hooks/use-active-workspace-members.js";

export type MemberOption = {
  id: string;
  name: string;
  user?: { image?: string | null } | null;
};

type SingleProps = {
  multiple?: false;
  label: string;
  emptyLabel: string;
  initialMember?: MemberOption | null;
  value?: string | null;
  disabled?: boolean;
  onChange: (id: string | null, member?: MemberOption) => void;
};

type MultipleProps = {
  multiple: true;
  label?: string;
  value: ReadonlyArray<string>;
  onChange: (ids: Array<string>) => void;
  initialMembers?: ReadonlyArray<MemberOption>;
  disabled?: boolean;
  locked?: ReadonlyMap<string, string>;
};

export function WorkspaceMemberSelect(props: SingleProps | MultipleProps) {
  return props.multiple ? (
    <MultipleMembers {...props} />
  ) : (
    <SingleMember {...props} />
  );
}

function SingleMember({
  label,
  emptyLabel,
  initialMember,
  value = initialMember?.id,
  disabled,
  onChange,
}: SingleProps) {
  const { t } = useTranslation("common");
  const [query, setQuery] = useState("");
  const { members, loading, failed, loadMore } =
    useActiveWorkspaceMembers(query);
  // Quick edit starts with only the assignee's ID and name. Look up the
  // profile only if this selection falls outside the loaded member page.
  const profile = useWorkspaceMemberAvatar(
    !loading &&
      !query &&
      initialMember &&
      initialMember.id === value &&
      initialMember.user === undefined &&
      !members.some((member) => member.id === value)
      ? value
      : undefined,
  );

  const options = new Map<string, MemberOption>();
  if (!query && initialMember) {
    options.set(
      initialMember.id,
      profile ? { ...initialMember, user: profile } : initialMember,
    );
  }
  for (const member of members) options.set(member.id, member);
  const items = [...options.values()].map((member) => ({
    value: member.id,
    label: member.name,
    icon: <MemberAvatar member={member} compact />,
  }));
  if (!query)
    items.unshift({
      value: "none",
      label: emptyLabel,
      icon: <CircleUserRound aria-hidden />,
    });

  return (
    <PropertySelect
      variant="chip"
      icon={<CircleUserRound aria-hidden />}
      emptyValue="none"
      disabled={disabled}
      search={{
        query,
        onQueryChange: setQuery,
        loading,
        error: failed ? t("query.failed") : undefined,
        loadMore,
        loadMoreLabel: t("action.load_more"),
      }}
      label={label}
      value={value ?? "none"}
      items={items}
      onValueChange={(id) => {
        if (!id || id === value) return;
        if (id === "none") return onChange(null);
        const member = options.get(id);
        if (member) onChange(id, member);
      }}
    />
  );
}

export function WorkspaceMemberName({ member }: { member: MemberOption }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <MemberAvatar member={member} compact />
      <span>{member.name}</span>
    </span>
  );
}

function MemberAvatar({
  member,
  compact,
}: {
  member: MemberOption;
  compact?: boolean;
}) {
  return (
    <Avatar
      aria-hidden
      size="sm"
      className={compact ? "data-[size=sm]:size-4" : "data-[size=sm]:size-5"}
    >
      {member.user?.image && <AvatarImage src={member.user.image} alt="" />}
      <AvatarFallback>{Array.from(member.name)[0]}</AvatarFallback>
    </Avatar>
  );
}

function MultipleMembers({
  value,
  onChange,
  label,
  disabled,
  locked,
  initialMembers = [],
}: MultipleProps) {
  const { t } = useTranslation(["common", "thread-ui"]);
  const title = label ?? t("field.members");
  // A fast reopen can reuse a closing popover, including its debounced search.
  const [session, setSession] = useState(0);
  const [picked, setPicked] = useState(() => new Map<string, MemberOption>());
  const known = new Map(initialMembers.map((member) => [member.id, member]));
  for (const member of picked.values()) known.set(member.id, member);
  const selected = new Set(value);
  const avatars = value
    .map((key) => known.get(key))
    .filter((member) => member !== undefined)
    .slice(0, 3);
  const count = t("members.count", { count: selected.size });

  function toggle(member: MemberOption, checked: boolean) {
    if (disabled || locked?.has(member.id)) return;
    if (checked) {
      setPicked((previous) => new Map(previous).set(member.id, member));
      onChange([...value, member.id]);
    } else {
      onChange(value.filter((key) => key !== member.id));
    }
  }

  return (
    <Popover
      onOpenChange={(open) => {
        if (open) setSession((previous) => previous + 1);
      }}
    >
      <PopoverTrigger
        render={
          <PropertyChip
            icon={
              avatars.length ? (
                <span className="*:ring-background flex -space-x-0.5 *:ring-1">
                  {avatars.map((member) => (
                    <MemberAvatar key={member.id} member={member} compact />
                  ))}
                </span>
              ) : (
                <UsersRound aria-hidden />
              )
            }
          />
        }
        aria-label={title}
        aria-description={count}
        disabled={disabled}
      >
        {selected.size ? count : title}
      </PopoverTrigger>
      <PopoverContent
        aria-label={title}
        align="start"
        className="max-w-[calc(100vw-1.5rem)] overflow-hidden"
      >
        <MemberChoices
          key={session}
          title={title}
          known={known}
          selected={selected}
          locked={locked}
          disabled={disabled}
          toggle={toggle}
        />
      </PopoverContent>
    </Popover>
  );
}

function MemberChoices({
  title,
  known,
  selected,
  locked,
  disabled,
  toggle,
}: {
  title: string;
  known: ReadonlyMap<string, MemberOption>;
  selected: ReadonlySet<string>;
  locked?: MultipleProps["locked"];
  disabled?: boolean;
  toggle: (member: MemberOption, checked: boolean) => void;
}) {
  const { t } = useTranslation(["common", "thread-ui"]);
  const id = useId();
  const [query, setQuery] = useState("");
  const { members, loading, failed, loadMore } =
    useActiveWorkspaceMembers(query);
  // Keep the row under the pointer when toggling several members in a row.
  const [initialChoices] = useState(known);
  const choices = new Map(query ? [] : initialChoices);
  for (const member of members) choices.set(member.id, member);
  if (!query) {
    for (const member of known.values()) {
      if (!choices.has(member.id)) choices.set(member.id, member);
    }
  }
  return (
    <div className="-m-4 flex max-h-[min(25rem,var(--available-height))] min-h-0 flex-col overflow-hidden">
      <div className="border-b px-3 py-2">
        <DataFilter
          size="sm"
          filters={[]}
          search={{
            placeholder: t("thread-ui:propertyList.search", {
              field: title,
            }),
          }}
          loading={loading}
          onChange={({ query }) => setQuery(query.trim())}
        />
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
        {[...choices.values()].map((member) => (
          <Label key={member.id} htmlFor={id + member.id}>
            <span
              className={dropdownItemVariants({
                className:
                  "hover:bg-muted focus-within:bg-muted flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 font-normal has-disabled:cursor-default",
              })}
            >
              <Checkbox
                id={id + member.id}
                aria-label={member.name}
                checked={selected.has(member.id)}
                disabled={disabled || locked?.has(member.id)}
                onCheckedChange={(checked) => toggle(member, checked)}
              />
              <MemberAvatar member={member} />
              <span className="min-w-0 truncate leading-5" title={member.name}>
                {member.name}
              </span>
              {locked?.has(member.id) && (
                <span className="text-muted-foreground ms-auto shrink-0 text-xs">
                  {locked.get(member.id)}
                </span>
              )}
            </span>
          </Label>
        ))}
        {failed && (
          <p role="alert" className="p-2">
            {t("query.failed")}
          </p>
        )}
        {!loading && !failed && !choices.size && (
          <p className="text-muted-foreground p-2" role="status">
            {t("query.no_matches")}
          </p>
        )}
        {loadMore && (
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            disabled={disabled || loading}
            onClick={loadMore}
          >
            {t("action.load_more")}
          </Button>
        )}
      </div>
    </div>
  );
}
