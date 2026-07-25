import {
    Box,
    Flex,
    Text,
    Button,
    Heading,
    Input,
    Stack,
    Field,
    Separator,
    Image,
    Spinner,
    Icon,
} from "@chakra-ui/react";
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MdOutlineAccountCircle, MdLockOutline, MdCheckCircleOutline, MdErrorOutline } from "react-icons/md";
import { FiTrash2, FiLogOut, FiShield, FiFileText, FiChevronRight } from "react-icons/fi";
import { LuCamera } from "react-icons/lu";
import { toaster } from "@/components/ui";
import { useUsers } from "@/features/users";
import { useAuth, DeleteAccountDialog, RemoveAvatarDialog, StepDownDialog } from "@/features/auth";
import { useImageURL } from "@/features/images";
import { ApiError } from "@/lib/api";
import { useLanguage } from "@/i18n";

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];

interface LegalLinkProps {
    icon: React.ElementType;
    label: string;
    onClick: () => void;
}

function LegalLink({ icon, label, onClick }: LegalLinkProps) {
    return (
        <Flex
            as="button"
            onClick={onClick}
            px={3.5}
            py={3}
            align="center"
            w="full"
            textAlign="left"
            borderRadius="xl"
            _hover={{ bg: "border", transform: "translateX(2px)", cursor: "pointer" }}
            _active={{ bg: { _light: "gray.100", _dark: "gray.600" }, transform: "translateX(0)" }}
            transition="all 0.2s cubic-bezier(0.16, 1, 0.3, 1)"
        >
            <Flex
                align="center"
                justify="center"
                w="36px"
                h="36px"
                minW="36px"
                bg="border"
                borderRadius="lg"
                color="muted"
                mr={3.5}
                flexShrink={0}
            >
                <Icon as={icon} fontSize="md" />
            </Flex>

            <Text
                fontSize="sm"
                color="text"
                fontWeight="500"
                flex="1"
                mr={2}
                textAlign="left"
            >
                {label}
            </Text>

            <Icon as={FiChevronRight} fontSize="md" color="muted" flexShrink={0} />
        </Flex>
    );
}

function SectionCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
    return (
        <Box
            bg="surface"
            borderRadius="2xl"
            border="1px solid"
            borderColor="border"
            overflow="hidden"
        >
            <Flex
                align="center"
                gap={3}
                px={{ base: 4, md: 6 }}
                py={4}
                borderBottom="1px solid"
                borderColor="border"
                bg="border"
            >
                <Flex
                    align="center"
                    justify="center"
                    w={8}
                    h={8}
                    borderRadius="lg"
                    bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                    color={{ _light: "pasture.600", _dark: "pasture.400" }}
                >
                    {icon}
                </Flex>
                <Text fontWeight="600" fontSize="sm" color="text" letterSpacing="-0.01em">
                    {title}
                </Text>
            </Flex>
            <Box p={{ base: 4, md: 6 }}>{children}</Box>
        </Box>
    );
}

function StatusBanner({ type, message }: { type: "success" | "error"; message: string }) {
    const isSuccess = type === "success";
    return (
        <Flex
            align="center"
            gap={2.5}
            px={4}
            py={3}
            borderRadius="lg"
            bg={isSuccess ? { _light: "pasture.50", _dark: "pasture.900" } : { _light: "red.50", _dark: "red.900" }}
            border="1px solid"
            borderColor={isSuccess ? { _light: "pasture.200", _dark: "pasture.700" } : { _light: "red.200", _dark: "red.700" }}
        >
            <Box color={isSuccess ? { _light: "pasture.600", _dark: "pasture.400" } : { _light: "red.500", _dark: "red.400" }} flexShrink={0}>
                {isSuccess ? <MdCheckCircleOutline size={16} /> : <MdErrorOutline size={16} />}
            </Box>
            <Text fontSize="sm" color={isSuccess ? { _light: "pasture.700", _dark: "pasture.300" } : { _light: "red.600", _dark: "red.300" }} fontWeight="500">
                {message}
            </Text>
        </Flex>
    );
}

export function ProfilePage() {
    const navigate = useNavigate();
    const { user, setUser, userIsSuperuser, refetchUser, handleLogout } = useAuth();
    const { update, remove, demote, users, isLoading: usersLoading } = useUsers();
    const { t } = useLanguage();

    const isLastSuperuser = userIsSuperuser && !usersLoading && users.filter((u) => u.is_superuser).length <= 1;

    const [demoteLoading, setDemoteLoading] = useState(false);
    const [stepDownDialogOpen, setStepDownDialogOpen] = useState(false);
    const [deleteAccountDialogOpen, setDeleteAccountDialogOpen] = useState(false);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const [name, setName] = useState(user?.name ?? "");
    const [nameLoading, setNameLoading] = useState(false);
    const [nameSuccess, setNameSuccess] = useState(false);
    const [nameError, setNameError] = useState<string | null>(null);

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [pwLoading, setPwLoading] = useState(false);
    const [pwSuccess, setPwSuccess] = useState(false);
    const [pwError, setPwError] = useState<string | null>(null);

    const avatarInputRef = useRef<HTMLInputElement>(null);
    const [avatarLoading, setAvatarLoading] = useState(false);
    const [avatarError, setAvatarError] = useState<string | null>(null);
    const [removeAvatarDialogOpen, setRemoveAvatarDialogOpen] = useState(false);
    const { url: avatarUrl } = useImageURL(user?.avatar_image_id);

    const initials = (user?.name ?? user?.email ?? "?")
        .split(" ")
        .map((w: string) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();

    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
            setAvatarError(t('profile.avatarInvalidFormat'));
            if (avatarInputRef.current) avatarInputRef.current.value = "";
            return;
        }
        if (file.size > MAX_AVATAR_SIZE_BYTES) {
            setAvatarError(t('profile.avatarTooLarge'));
            if (avatarInputRef.current) avatarInputRef.current.value = "";
            return;
        }

        setAvatarError(null);
        setAvatarLoading(true);
        try {
            await update(user!.id, { name: user?.name ?? "", email: user!.email, password: "", avatar: file });
            refetchUser();
            toaster.create({
                title: t('profile.avatarUpdatedToast'),
                description: t('profile.avatarUpdatedDescription'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            setAvatarError(t('profile.avatarUploadError'));
        } finally {
            setAvatarLoading(false);
            if (avatarInputRef.current) avatarInputRef.current.value = "";
        }
    };

    const handleAvatarRemove = async () => {
        if (avatarLoading) return;

        setAvatarError(null);
        setAvatarLoading(true);
        try {
            await update(user!.id, { name: user?.name ?? "", email: user!.email, password: "", remove_avatar: true });
            refetchUser();
            toaster.create({
                title: t('profile.avatarRemovedToast'),
                description: t('profile.avatarRemovedDescription'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            setAvatarError(t('profile.avatarRemoveError'));
        } finally {
            setAvatarLoading(false);
        }
    };

    const handleStepDown = async () => {
        setDemoteLoading(true);
        try {
            await demote(user!.id);
            refetchUser();
            toaster.create({
                title: t('profile.stepDownSuccessToast'),
                description: t('profile.stepDownSuccessDescription'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            const isLastSuperuserError = err instanceof ApiError && err.status === 400;
            toaster.create({
                title: t('profile.stepDownErrorToast'),
                description: isLastSuperuserError ? t('profile.stepDownLastSuperuserError') : t('profile.stepDownErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setDemoteLoading(false);
        }
    };

    const handleDeleteAccount = async () => {
        setDeleteLoading(true);
        try {
            await remove(user?.id ?? "");
            handleLogout();
            setUser(null);
            navigate("/sign-in");
        } catch {
            toaster.create({
                title: t('profile.deleteErrorToast'),
                description: t('profile.deleteErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setDeleteLoading(false);
        }
    };

    const handleNameSave = async () => {
        setNameError(null);
        setNameSuccess(false);
        if (!name.trim()) {
            setNameError(t('profile.nameEmptyError'));
            return;
        }
        setNameLoading(true);
        try {
            await update(user!.id, { name: name.trim(), email: user!.email, password: "" });
            setNameSuccess(true);
            refetchUser();
            setTimeout(() => setNameSuccess(false), 3000);
        } catch (err) {
            console.log(err instanceof Error ? err.message : "");
            setNameError(t('profile.nameUpdateError'));
        } finally {
            setNameLoading(false);
        }
    };

    const handlePasswordSave = async () => {
        setPwError(null);
        setPwSuccess(false);
        if (!currentPassword) {
            setPwError(t('profile.passwordCurrentRequired'));
            return;
        }
        if (newPassword.length < 8) {
            setPwError(t('profile.passwordTooShort'));
            return;
        }
        if (newPassword !== confirmPassword) {
            setPwError(t('profile.passwordMismatch'));
            return;
        }
        setPwLoading(true);
        try {
            await update(user!.id, { name: user?.name ?? "", email: user!.email, password: newPassword });
            setPwSuccess(true);
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setTimeout(() => setPwSuccess(false), 3000);
        } catch (err) {
            console.log(err instanceof Error ? err.message : "");
            setPwError(t('profile.passwordUpdateError'));
        } finally {
            setPwLoading(false);
        }
    };

    return (
        <>
            <Box flex="1" minH="100vh" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 5, md: 8 }}>
                    <Flex
                        direction={{ base: "column", md: "row" }}
                        justify="space-between"
                        align={{ base: "flex-start", md: "center" }}
                        gap={3}
                        mb={{ base: 5, md: 8 }}
                        w="full"
                        maxW="640px"
                        mx="auto"
                    >
                        <Heading fontSize={{ base: "xl", md: "2xl" }} fontWeight="700" color="text">
                            {t('profile.pageTitle')}
                        </Heading>
                    </Flex>

                    <Stack gap={6} w="full" maxW="640px" mx="auto">
                        <Box
                            bg="surface"
                            borderRadius="2xl"
                            border="1px solid"
                            borderColor="border"
                            overflow="hidden"
                        >
                            <Flex
                                direction="column"
                                align="center"
                                gap={3}
                                px={{ base: 4, md: 6 }}
                                py={8}
                                bgGradient="to-b"
                                gradientFrom="pasture.600"
                                gradientTo="pasture.700"
                            >
                                <Box
                                    position="relative"
                                    cursor={avatarLoading ? "not-allowed" : "pointer"}
                                    onClick={() => !avatarLoading && avatarInputRef.current?.click()}
                                >
                                    <input
                                        ref={avatarInputRef}
                                        type="file"
                                        accept="image/png,image/svg+xml,image/webp,image/jpeg"
                                        style={{ display: "none" }}
                                        onChange={handleAvatarChange}
                                    />
                                    <Flex
                                        align="center"
                                        justify="center"
                                        w={16}
                                        h={16}
                                        borderRadius="full"
                                        bg="whiteAlpha.200"
                                        color="white"
                                        fontWeight="700"
                                        fontSize="xl"
                                        boxShadow="lg"
                                        letterSpacing="-0.02em"
                                        border="2px solid"
                                        borderColor="whiteAlpha.400"
                                        overflow="hidden"
                                    >
                                        {avatarLoading ? (
                                            <Spinner size="sm" color="white" />
                                        ) : avatarUrl ? (
                                            <Image
                                                src={avatarUrl}
                                                alt={user?.name ?? user?.email ?? "Avatar"}
                                                w="full"
                                                h="full"
                                                objectFit="cover"
                                                borderRadius="full"
                                            />
                                        ) : (
                                            initials
                                        )}
                                    </Flex>
                                    <Flex
                                        position="absolute"
                                        bottom={0}
                                        right={0}
                                        align="center"
                                        justify="center"
                                        w={6}
                                        h={6}
                                        borderRadius="full"
                                        bg="white"
                                        color="pasture.600"
                                        border="2px solid"
                                        borderColor="pasture.700"
                                        boxShadow="sm"
                                    >
                                        <LuCamera size={12} />
                                    </Flex>
                                </Box>

                                {avatarUrl && (
                                    <Text
                                        fontSize="xs"
                                        color="whiteAlpha.700"
                                        fontWeight="500"
                                        cursor={avatarLoading ? "not-allowed" : "pointer"}
                                        _hover={avatarLoading ? undefined : { color: "white", textDecoration: "underline" }}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (!avatarLoading) setRemoveAvatarDialogOpen(true);
                                        }}
                                        role="button"
                                    >
                                        {t('profile.removePhoto')}
                                    </Text>
                                )}
                                <Box textAlign="center">
                                    <Text fontWeight="700" fontSize="md" color="white" letterSpacing="-0.01em">
                                        {user?.name || "—"}
                                    </Text>
                                    <Text fontSize="sm" color="whiteAlpha.700" mt={0.5} wordBreak="auto-phrase">
                                        {user?.email}
                                    </Text>
                                </Box>
                            </Flex>

                            {avatarError && (
                                <Box px={{ base: 4, md: 6 }} pt={3}>
                                    <StatusBanner type="error" message={avatarError} />
                                </Box>
                            )}

                            <Stack gap={0} divideY="1px" divideColor="border">
                                <Flex px={5} py={3.5} justify="space-between" align="center">
                                    <Text fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                        {t('profile.nameField')}
                                    </Text>
                                    <Text fontSize="sm" color="text" fontWeight="500">
                                        {user?.name || "—"}
                                    </Text>
                                </Flex>
                            </Stack>
                        </Box>

                        <SectionCard icon={<MdOutlineAccountCircle size={16} />} title={t('profile.displayNameSectionTitle')}>
                            <Stack gap={4}>
                                <Field.Root>
                                    <Field.Label fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                        {t('profile.nameField')}
                                    </Field.Label>
                                    <Input
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder={t('profile.namePlaceholder')}
                                        onKeyDown={(e) => e.key === "Enter" && handleNameSave()}
                                    />
                                </Field.Root>

                                {nameError && <StatusBanner type="error" message={nameError} />}
                                {nameSuccess && <StatusBanner type="success" message={t('profile.nameUpdatedSuccess')} />}

                                <Flex justify={{ base: "stretch", md: "flex-end" }}>
                                    <Button
                                        bg="primary"
                                        color={{ _light: "white", _dark: "gray.900" }}
                                        _hover={{ bg: "primaryHover" }}
                                        size="sm"
                                        px={5}
                                        fontWeight="600"
                                        fontSize="sm"
                                        borderRadius="lg"
                                        onClick={handleNameSave}
                                        loading={nameLoading}
                                        w={{ base: "full", md: "auto" }}
                                    >
                                        {t('profile.saveChanges')}
                                    </Button>
                                </Flex>
                            </Stack>
                        </SectionCard>

                        <SectionCard icon={<MdLockOutline size={16} />} title={t('profile.passwordSectionTitle')}>
                            <Stack gap={4}>
                                <Field.Root>
                                    <Field.Label fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                        {t('profile.currentPasswordLabel')}
                                    </Field.Label>
                                    <Input
                                        type="password"
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        placeholder="••••••••"
                                    />
                                </Field.Root>

                                <Separator />

                                <Field.Root>
                                    <Field.Label fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                        {t('profile.newPasswordLabel')}
                                    </Field.Label>
                                    <Input
                                        type="password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder={t('profile.newPasswordPlaceholder')}
                                    />
                                </Field.Root>

                                <Field.Root>
                                    <Field.Label fontSize="xs" fontWeight="600" color="muted" textTransform="uppercase" letterSpacing="0.06em">
                                        {t('profile.confirmNewPasswordLabel')}
                                    </Field.Label>
                                    <Input
                                        type="password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        placeholder={t('profile.confirmNewPasswordPlaceholder')}
                                        onKeyDown={(e) => e.key === "Enter" && handlePasswordSave()}
                                    />
                                </Field.Root>

                                {newPassword.length > 0 && (
                                    <Flex gap={1.5} align="center">
                                        {[...Array(4)].map((_, i) => {
                                            const strength = Math.min(Math.floor(newPassword.length / 3), 4);
                                            const colors = ["red.400", "orange.400", "yellow.400", { _light: "pasture.500", _dark: "pasture.400" }];
                                            return (
                                                <Box
                                                    key={i}
                                                    h="3px"
                                                    flex={1}
                                                    borderRadius="full"
                                                    bg={i < strength ? colors[strength - 1] : { _light: "gray.200", _dark: "gray.700" }}
                                                    transition="background 0.2s"
                                                />
                                            );
                                        })}
                                        <Text fontSize="xs" color="muted" ml={1} whiteSpace="nowrap">
                                            {newPassword.length < 4 ? t('profile.strengthWeak') : newPassword.length < 8 ? t('profile.strengthFair') : newPassword.length < 12 ? t('profile.strengthGood') : t('profile.strengthStrong')}
                                        </Text>
                                    </Flex>
                                )}

                                {pwError && <StatusBanner type="error" message={pwError} />}
                                {pwSuccess && <StatusBanner type="success" message={t('profile.passwordUpdatedSuccess')} />}

                                <Flex justify={{ base: "stretch", md: "flex-end" }}>
                                    <Button
                                        bg="primary"
                                        color={{ _light: "white", _dark: "gray.900" }}
                                        _hover={{ bg: "primaryHover" }}
                                        size="sm"
                                        px={5}
                                        fontWeight="600"
                                        fontSize="sm"
                                        borderRadius="lg"
                                        onClick={handlePasswordSave}
                                        loading={pwLoading}
                                        w={{ base: "full", md: "auto" }}
                                    >
                                        {t('profile.changePasswordButton')}
                                    </Button>
                                </Flex>
                            </Stack>
                        </SectionCard>

                        <Box>
                            <Text
                                fontSize="2xs"
                                fontWeight="700"
                                color="muted"
                                textTransform="uppercase"
                                letterSpacing="0.08em"
                                px={2}
                                mb={2}
                            >
                                {t('profile.legalSectionTitle')}
                            </Text>
                            <Box
                                bg="surface"
                                border="1px solid"
                                borderColor="border"
                                borderRadius="2xl"
                                p={1.5}
                            >
                                <Stack gap={1}>
                                    <LegalLink
                                        icon={FiShield}
                                        label={t('profile.privacyPolicy')}
                                        onClick={() => navigate("/legal/privacy")}
                                    />
                                    <Box borderBottomWidth="1px" borderColor="border/40" mx={3} />
                                    <LegalLink
                                        icon={FiFileText}
                                        label={t('profile.termsOfUse')}
                                        onClick={() => navigate("/legal/terms")}
                                    />
                                </Stack>
                            </Box>
                        </Box>

                        <Stack gap={2}>
                            {userIsSuperuser && (
                                <>
                                    <Button
                                        variant="ghost"
                                        color="text"
                                        border="1px solid"
                                        borderColor="border"
                                        bg="surface"
                                        _hover={{ bg: "border" }}
                                        onClick={() => setStepDownDialogOpen(true)}
                                        loading={demoteLoading}
                                        disabled={isLastSuperuser}
                                        w="full"
                                        justifyContent="flex-start"
                                        gap={2}
                                        fontWeight="500"
                                        fontSize="sm"
                                    >
                                        <FiShield />
                                        {t('profile.stepDownButton')}
                                    </Button>
                                    {isLastSuperuser && (
                                        <Text fontSize="xs" color="muted" px={1}>
                                            {t('profile.stepDownLastSuperuserHelp')}
                                        </Text>
                                    )}
                                </>
                            )}
                            <Button
                                variant="ghost"
                                color="muted"
                                border="1px solid"
                                borderColor="border"
                                bg="surface"
                                _hover={{ bg: "border" }}
                                onClick={handleLogout}
                                w="full"
                                justifyContent="flex-start"
                                gap={2}
                                fontWeight="500"
                                fontSize="sm"
                            >
                                <FiLogOut />
                                {t('profile.signOut')}
                            </Button>
                        </Stack>

                        <Box
                            border="1px solid"
                            borderColor={{ _light: "red.200", _dark: "red.700" }}
                            borderRadius="xl"
                            p={4}
                            bg={{ _light: "red.50", _dark: "red.900" }}
                        >
                            <Text fontSize="xs" fontWeight="700" color={{ _light: "red.600", _dark: "red.300" }} textTransform="uppercase" letterSpacing="0.06em" mb={3}>
                                {t('profile.dangerZoneTitle')}
                            </Text>
                            <Button
                                variant="ghost"
                                color={{ _light: "red.600", _dark: "red.300" }}
                                border="1px solid"
                                borderColor={{ _light: "red.200", _dark: "red.700" }}
                                bg="surface"
                                _hover={{ bg: { _light: "red.100", _dark: "red.800" }, borderColor: { _light: "red.300", _dark: "red.600" } }}
                                onClick={() => setDeleteAccountDialogOpen(true)}
                                w="full"
                                justifyContent="flex-start"
                                gap={2}
                                fontWeight="500"
                                fontSize="sm"
                            >
                                <FiTrash2 />
                                {t('profile.deleteAccount')}
                            </Button>
                        </Box>
                    </Stack>
                </Box>
            </Box>

            <StepDownDialog
                open={stepDownDialogOpen}
                onClose={() => setStepDownDialogOpen(false)}
                onConfirm={handleStepDown}
                isLoading={demoteLoading}
            />
            <DeleteAccountDialog
                open={deleteAccountDialogOpen}
                onClose={() => setDeleteAccountDialogOpen(false)}
                onConfirm={handleDeleteAccount}
                isLoading={deleteLoading}
            />
            <RemoveAvatarDialog
                open={removeAvatarDialogOpen}
                onClose={() => setRemoveAvatarDialogOpen(false)}
                onConfirm={handleAvatarRemove}
                isLoading={avatarLoading}
            />
        </>
    );
}
