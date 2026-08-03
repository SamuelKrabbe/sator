import { LuCalculator, LuColumns3, LuSprout, LuUser } from 'react-icons/lu';
import { type IconType } from "react-icons";
import { type DictKey } from "@/i18n";

export interface NavItem {
    labelKey: DictKey;
    path: string;
    icon: IconType;
}

export const NAV_ITEMS: NavItem[] = [
    { labelKey: "nav.calculator", path: "/", icon: LuCalculator },
    { labelKey: "nav.cultivars", path: "/cultivars", icon: LuSprout },
    { labelKey: "nav.comparison", path: "/comparison", icon: LuColumns3 },
    { labelKey: "nav.profile", path: "/profile", icon: LuUser },
];
