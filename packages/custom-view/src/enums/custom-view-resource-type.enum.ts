const description = "Registered list resources for saved views.";

export const CustomViewResourceType = Object.freeze<Record<string, string>>({});
export const customViewResourceTypeEnum = {
  type: CustomViewResourceType,
  name: "CustomViewResourceType",
  description,
};

export const UserCustomViewResourceType = Object.freeze<Record<string, string>>(
  {},
);
export const userCustomViewResourceTypeEnum = {
  type: UserCustomViewResourceType,
  name: "UserCustomViewResourceType",
  description,
};

export const WorkspaceCustomViewResourceType = Object.freeze<
  Record<string, string>
>({});
export const workspaceCustomViewResourceTypeEnum = {
  type: WorkspaceCustomViewResourceType,
  name: "WorkspaceCustomViewResourceType",
  description,
};
