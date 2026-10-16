import {
    MdHandshake, MdLocalOffer, MdKey, MdStraighten, MdGrass, MdGroup, MdAccountCircle,
    MdOutlineHandshake, MdOutlineLocalOffer, MdOutlineKey, MdOutlineStraighten, MdOutlineGrass,
    MdOutlineGroup, MdOutlineAccountCircle, MdCallToAction, MdOutlineCallToAction,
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
    section?: string;
    /** M3's bottom bar holds five destinations at most; the rest live in the account panel. */
    inMobileBar?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
    { labelKey: "nav.partners", path: "/partners", icon: MdOutlineHandshake, iconActive: MdHandshake, section: "management" },
    { labelKey: "nav.brands", path: "/brands", icon: MdOutlineLocalOffer, iconActive: MdLocalOffer, section: "management" },
    { labelKey: "nav.codes", path: "/codes", icon: MdOutlineKey, iconActive: MdKey, section: "management" },
    { labelKey: "nav.standards", path: "/standards", icon: MdOutlineStraighten, iconActive: MdStraighten, section: "management" },
    { labelKey: "nav.cultivars", path: "/cultivars", icon: MdOutlineGrass, iconActive: MdGrass, section: "management" },
    { labelKey: "nav.users", path: "/users", icon: MdOutlineGroup, iconActive: MdGroup, section: "management", inMobileBar: false },
    { labelKey: "nav.footer", path: "/footer", icon: MdOutlineCallToAction, iconActive: MdCallToAction, section: "management", inMobileBar: false },
    { labelKey: "nav.profile", path: "/profile", icon: MdOutlineAccountCircle, iconActive: MdAccountCircle, section: "mobile", inMobileBar: false },
];
