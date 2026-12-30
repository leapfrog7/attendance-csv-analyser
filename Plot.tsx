import { useEffect, useRef } from "react";
import { init, use, getInstanceByDom } from "echarts/core";
import type { EChartsCoreOption } from "echarts/core";
import { BarChart, LineChart, ScatterChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
use([
  BarChart,
  LineChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  SVGRenderer,
]);
export const tones = ["#7261ad", "#c47728", "#bb5467", "#187568"];
export function Plot({
  option,
  click,
  height = 240,
  label,
}: {
  option: EChartsCoreOption;
  click: (index: number, series: number) => void;
  height?: number;
  label: string;
}) {
  const node = useRef<HTMLDivElement>(null);
  const handler = useRef(click);
  handler.current = click;
  useEffect(() => {
    const el = node.current!;
    const chart = init(el, undefined, { renderer: "svg" });
    chart.on("click", (p) => {
      if (p.componentType === "series" && Number.isInteger(p.dataIndex))
        handler.current(p.dataIndex, p.seriesIndex ?? 0);
    });
    const observer = new ResizeObserver(() => {
      if (el.clientWidth) chart.resize();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, []);
  useEffect(() => {
    const chart = getInstanceByDom(node.current!);
    chart?.setOption(
      {
        textStyle: {
          fontFamily: "Inter Variable, sans-serif",
          color: "#52617a",
        },
        animationDuration: 180,
        animationDurationUpdate: 200,
        animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        tooltip: { trigger: "axis", renderMode: "richText", confine: true },
        ...option,
      },
      true,
    );
  }, [option]);
  return (
    <div
      role="img"
      aria-label={label}
      ref={node}
      style={{ height }}
      className="w-full min-w-0"
    />
  );
}
