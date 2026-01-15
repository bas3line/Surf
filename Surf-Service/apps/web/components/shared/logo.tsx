import { Icons } from "@surf/ui/components/icons";

const Logo = () => {
  return (
    <h1 className="flex items-center gap-2.5 text-2xl font-bold">
      <Icons.logo className="size-7" />
      <span className="bg-gradient-to-r from-white to-white/70 bg-clip-text font-semibold tracking-tight text-transparent">
        Surf
      </span>
    </h1>
  );
};

export default Logo;
