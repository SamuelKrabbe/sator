import { FiUsers } from 'react-icons/fi';
import { MdOutlineGrass, MdOutlineAccountCircle } from "react-icons/md";
import { LuHandshake, LuTags, LuRuler } from 'react-icons/lu';
import { type IconType } from "react-icons";
import { type DictKey } from "@/i18n";

export interface NavItem {
    labelKey: DictKey;
    path: string;
    icon: IconType;
    section?: string;
}

export const NAV_ITEMS: NavItem[] = [
    { labelKey: "nav.partners", path: "/partners", icon: LuHandshake, section: "management" },
    { labelKey: "nav.brands", path: "/brands", icon: LuTags, section: "management" },
    { labelKey: "nav.standards", path: "/standards", icon: LuRuler, section: "management" },
    { labelKey: "nav.cultivars", path: "/cultivars", icon: MdOutlineGrass, section: "management" },
    { labelKey: "nav.users", path: "/users", icon: FiUsers, section: "management" },
    { labelKey: "nav.profile", path: "/profile", icon: MdOutlineAccountCircle, section: "mobile" },
];
