import type { DatabaseViewType } from "../../db/types";
import { DatabaseBoard } from "./DatabaseBoard";
import type { DatabaseBoardProps } from "./DatabaseBoard";
import { DatabaseTableCanvas } from "./DatabaseTableCanvas";
import type { DatabaseTableCanvasProps } from "./DatabaseTableCanvas";

export interface DatabaseCanvasProps {
  viewType: DatabaseViewType;
  tableProps: DatabaseTableCanvasProps;
  boardProps: DatabaseBoardProps;
}

export function DatabaseCanvas({
  viewType,
  tableProps,
  boardProps,
}: DatabaseCanvasProps) {
  if (viewType === "table") return <DatabaseTableCanvas {...tableProps} />;
  return <DatabaseBoard {...boardProps} />;
}
