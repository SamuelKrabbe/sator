import {
    MdCalculate, MdViewColumn, MdGrass,
    MdOutlineCalculate, MdOutlineViewColumn, MdOutlineGrass,
} from 'react-icons/md';
import { type IconType } from "react-icons";
import { type DictKey } from "@/i18n";

export interface NavItem {
    labelKey: DictKey;
    path: string;
    /** M3 marks the active destination with the filled glyph and the rest with
        the outlined one, so every variant needs both. */
    icon: IconType;
    iconActive: IconType;
}

export const NAV_ITEMS: NavItem[] = [
    { labelKey: "nav.calculator", path: "/", icon: MdOutlineCalculate, iconActive: MdCalculate },
    { labelKey: "nav.cultivars", path: "/cultivars", icon: MdOutlineGrass, iconActive: MdGrass },
    { labelKey: "nav.comparison", path: "/comparison", icon: MdOutlineViewColumn, iconActive: MdViewColumn },
];
