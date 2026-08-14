import {
    MdCalculate, MdBalance, MdGrass,
    MdOutlineCalculate, MdOutlineBalance, MdOutlineGrass,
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

// The calculator sits in the middle: it is the destination people return to
// between the other two, and on a phone the centre is the easiest reach.
export const NAV_ITEMS: NavItem[] = [
    { labelKey: "nav.comparison", path: "/comparison", icon: MdOutlineBalance, iconActive: MdBalance },
    { labelKey: "nav.calculator", path: "/", icon: MdOutlineCalculate, iconActive: MdCalculate },
    { labelKey: "nav.cultivars", path: "/cultivars", icon: MdOutlineGrass, iconActive: MdGrass },
];
