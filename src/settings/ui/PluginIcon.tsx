import { useTint } from "./tint";

/** Biểu tượng plugin trên nền màu của nó; không có thì hiện chữ cái đầu. */
export function PluginIcon({
  icon,
  name,
  className = "",
}: {
  icon: string | null | undefined;
  name: string;
  className?: string;
}) {
  const tint = useTint(icon);
  const cls = `plugin-icon ${className}`;
  return icon ? (
    <img alt="" src={icon} className={cls} style={{ background: tint }} />
  ) : (
    <span aria-hidden="true" className={cls}>
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
