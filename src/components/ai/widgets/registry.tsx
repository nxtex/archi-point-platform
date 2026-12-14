/**
 * Registre central des widgets : un type de bloc = un composant.
 * Un type inconnu n'est jamais deviné ni rendu approximativement.
 */
import type { ReactElement } from "react";
import type { Block, BlockType } from "@/lib/archi/contract";
import { CapabilitiesWidget } from "./CapabilitiesWidget";
import { ChartWidget } from "./ChartWidget";
import { EntitiesWidget } from "./EntitiesWidget";
import { FormWidget } from "./FormWidget";
import { InsightsWidget } from "./InsightsWidget";
import { KpiWidget } from "./KpiWidget";
import { MapWidget } from "./MapWidget";
import { NoticeWidget } from "./NoticeWidget";
import { TableWidget } from "./TableWidget";
import { TimelineWidget } from "./TimelineWidget";
import type { WidgetHandlers } from "./shared";

type Renderer<T extends BlockType> = (block: Extract<Block, { type: T }>, handlers: WidgetHandlers) => ReactElement;
type Registry = { [K in BlockType]: Renderer<K> };

export const WIDGET_REGISTRY: Registry = {
  kpi: (block) => <KpiWidget block={block} />,
  table: (block) => <TableWidget block={block} />,
  chart: (block) => <ChartWidget block={block} />,
  timeline: (block) => <TimelineWidget block={block} />,
  entities: (block, handlers) => <EntitiesWidget block={block} handlers={handlers} />,
  map: (block) => <MapWidget block={block} />,
  insights: (block) => <InsightsWidget block={block} />,
  capabilities: (block, handlers) => <CapabilitiesWidget block={block} handlers={handlers} />,
  notice: (block) => <NoticeWidget block={block} />,
  form: (block, handlers) => <FormWidget block={block} handlers={handlers} />,
};

export function renderBlock(block: Block, handlers: WidgetHandlers): ReactElement | null {
  const render = WIDGET_REGISTRY[block.type] as ((block: Block, handlers: WidgetHandlers) => ReactElement) | undefined;
  return render ? render(block, handlers) : null;
}
