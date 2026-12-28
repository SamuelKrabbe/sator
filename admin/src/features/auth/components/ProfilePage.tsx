import {
    Box,
    Flex,
    Text,
    chakra,
    Button,
    Input,
    Stack,
    Separator,
    Image,
    Spinner,
} from "@chakra-ui/react";
import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
    MdAccountCircle,
    MdLock,
    MdCheckCircleOutline,
    MdErrorOutline,
    MdDeleteOutline,
    MdLogout,
    MdShield,
    MdPhotoCamera,
} from "react-icons/md";
import { toaster, PasswordInput } from "@/components/ui";
import { FormField, useFieldErrors, useFocusFirstInvalid } from "@/components/common";
// Caminho direto: o barrel reexporta AccountSurface, que importa este arquivo de volta, e o ciclo
// só resolve porque todo binding é função içada.
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import { useUsers } from "@/features/users";
import { useAuth, DeleteAccountDialog, RemoveAvatarDialog, StepDownDialog } from "@/features/auth";
import { useImageURL } from "@/features/images";
import { ApiError } from "@/lib/api";
import { useLanguage } from "@/i18n";

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ["image/png", "image/svg+xml", "image/webp", "image/jpeg"];

function SectionCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
    return (
        <Box
            bg="surface"
            borderRadius="surface"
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
                bg="surfaceContainer.low"
            >
                <Flex
                    align="center"
                    justify="center"
                    w={8}
                    h={8}
                    borderRadius="control"
                    bg="primaryContainer"
                    color="onPrimaryContainer"
                >
                    {icon}
                </Flex>
                <Text textStyle="cardTitle" color="text">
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
            gap={2}
            px={4}
            py={3}
            borderRadius="control"
            bg={isSuccess ? "successContainer" : "dangerContainer"}
            border="1px solid"
            borderColor={isSuccess ? "success" : "danger"}
            color={isSuccess ? "onSuccessContainer" : "onDangerContainer"}
        >
            <Box flexShrink={0}>
                {isSuccess ? <MdCheckCircleOutline size={16} /> : <MdErrorOutline size={16} />}
            </Box>
            <Text textStyle="body">{message}</Text>
        </Flex>
    );
}

export function ProfilePage() {
    usePageHeader('pageTitles.profile');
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
    const nameFields = useFieldErrors({ name: name.trim() ? null : t('profile.nameEmptyError') });
    const nameFocus = useFocusFirstInvalid();
    const pwFields = useFieldErrors({
        current: currentPassword ? null : t('profile.passwordCurrentRequired'),
        next: newPassword.length < 8 ? t('profile.passwordTooShort') : null,
        confirm: confirmPassword !== newPassword ? t('profile.passwordMismatch') : null,
    });
    const pwFocus = useFocusFirstInvalid();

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

    const handleNameSave = async (e: FormEvent) => {
        e.preventDefault();
        if (nameLoading) return;
        setNameError(null);
        setNameSuccess(false);
        if (!nameFields.validate()) {
            nameFocus.focusFirstInvalid();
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

    const handlePasswordSave = async (e: FormEvent) => {
        e.preventDefault();
        if (pwLoading) return;
        setPwError(null);
        setPwSuccess(false);
        if (!pwFields.validate()) {
            pwFocus.focusFirstInvalid();
            return;
        }
        setPwLoading(true);
        try {
            await update(user!.id, { name: user?.name ?? "", email: user!.email, password: newPassword, current_password: currentPassword });
            setPwSuccess(true);
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            pwFields.reset();
            setTimeout(() => setPwSuccess(false), 3000);
        } catch (err) {
            console.log(err instanceof Error ? err.message : "");
            const code = err instanceof ApiError ? err.code : undefined;
            setPwError(
                code === 'invalid_current_password' ? t('profile.passwordCurrentWrong')
                : code === 'current_password_rate_limited' ? t('profile.passwordRateLimited')
                : t('profile.passwordUpdateError'),
            );
        } finally {
            setPwLoading(false);
        }
    };

    return (
        <>
            <Box flex="1" minH="full" bg="bg">
                <Box>
                    <Stack gap={6} w="full" maxW="640px" mx="auto">
                        <Box
                            bg="surface"
                            borderRadius="surface"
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
                                bg="primaryContainer"
                                color="onPrimaryContainer"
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
                                        bg="onPrimaryContainer/10"
                                        textStyle="metric"
                                        boxShadow="popover"
                                        border="2px solid"
                                        borderColor="onPrimaryContainer/20"
                                        overflow="hidden"
                                    >
                                        {avatarLoading ? (
                                            <Spinner size="sm" color="onPrimaryContainer" />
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
                                        bg="primary"
                                        color="onPrimary"
                                        border="2px solid"
                                        borderColor="primaryContainer"
                                        boxShadow="popover"
                                    >
                                        <MdPhotoCamera size={12} />
                                    </Flex>
                                </Box>

                                {avatarUrl && (
                                    <chakra.button
                                        type="button"
                                        textStyle="label"
                                        color="onPrimaryContainer/70"
                                        bg="transparent"
                                        p={0}
                                        cursor={avatarLoading ? "not-allowed" : "pointer"}
                                        _hover={avatarLoading ? undefined : { color: "onPrimaryContainer", textDecoration: "underline" }}
                                        disabled={avatarLoading}
                                        onClick={() => setRemoveAvatarDialogOpen(true)}
                                    >
                                        {t('profile.removePhoto')}
                                    </chakra.button>
                                )}
                                <Box textAlign="center">
                                    <Text textStyle="cardTitle" color="onPrimaryContainer">
                                        {user?.name || "—"}
                                    </Text>
                                    <Text textStyle="bodySm" color="onPrimaryContainer/70" mt={1} wordBreak="auto-phrase">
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
                                <Flex px={4} py={3} justify="space-between" align="center">
                                    <Text textStyle="label" color="muted" textTransform="uppercase">
                                        {t('profile.nameField')}
                                    </Text>
                                    <Text textStyle="body" color="text">
                                        {user?.name || "—"}
                                    </Text>
                                </Flex>
                            </Stack>
                        </Box>

                        <SectionCard icon={<MdAccountCircle size={16} />} title={t('profile.displayNameSectionTitle')}>
                            <form ref={nameFocus.containerRef} noValidate onSubmit={handleNameSave}>
                                <Stack gap={4}>
                                    <FormField label={t('profile.nameField')} errorText={nameFields.errorFor("name")} required>
                                        <Input
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            onBlur={() => nameFields.touch("name")}
                                            autoComplete="name"
                                            placeholder={t('profile.namePlaceholder')}
                                        />
                                    </FormField>

                                    {nameError && <StatusBanner type="error" message={nameError} />}
                                    {nameSuccess && <StatusBanner type="success" message={t('profile.nameUpdatedSuccess')} />}

                                    <Flex justify={{ base: "stretch", md: "flex-end" }}>
                                        <Button
                                            bg="primary"
                                            color="onPrimary"
                                            _hover={{ bg: "primaryHover" }}
                                            size="sm"
                                            px={4}
                                            textStyle="body"
                                            borderRadius="control"
                                            type="submit"
                                            minH={{ base: 12, md: "auto" }}
                                            loading={nameLoading}
                                            w={{ base: "full", md: "auto" }}
                                        >
                                            {t('profile.saveChanges')}
                                        </Button>
                                    </Flex>
                                </Stack>
                            </form>
                        </SectionCard>

                        <SectionCard icon={<MdLock size={16} />} title={t('profile.passwordSectionTitle')}>
                            <form ref={pwFocus.containerRef} noValidate onSubmit={handlePasswordSave}>
                                <Stack gap={4}>
                                    <FormField label={t('profile.currentPasswordLabel')} errorText={pwFields.errorFor("current")} required>
                                        <PasswordInput
                                            value={currentPassword}
                                            onChange={(e) => setCurrentPassword(e.target.value)}
                                            onBlur={() => pwFields.touch("current")}
                                            autoComplete="current-password"
                                            placeholder="••••••••"
                                        />
                                    </FormField>

                                    <Separator />

                                    <FormField label={t('profile.newPasswordLabel')} errorText={pwFields.errorFor("next")} required>
                                        <PasswordInput
                                            value={newPassword}
                                            onChange={(e) => setNewPassword(e.target.value)}
                                            onBlur={() => pwFields.touch("next")}
                                            autoComplete="new-password"
                                            placeholder={t('profile.newPasswordPlaceholder')}
                                        />
                                    </FormField>

                                    <FormField label={t('profile.confirmNewPasswordLabel')} errorText={pwFields.errorFor("confirm")} required>
                                        <PasswordInput
                                            value={confirmPassword}
                                            onChange={(e) => setConfirmPassword(e.target.value)}
                                            onBlur={() => pwFields.touch("confirm")}
                                            autoComplete="new-password"
                                            placeholder={t('profile.confirmNewPasswordPlaceholder')}
                                        />
                                    </FormField>

                                    {newPassword.length > 0 && (
                                        <Flex gap={1} align="center">
                                            {[...Array(4)].map((_, i) => {
                                                const strength = Math.min(Math.floor(newPassword.length / 3), 4);
                                                // Três papéis em quatro segmentos: os dois degraus de cima são ambos "forte o bastante", e não
                                                // há quarto tom semântico de onde inventar um.
                                                const tones = ["danger", "warning", "success", "success"];
                                                return (
                                                    <Box
                                                        key={i}
                                                        h="3px"
                                                        flex={1}
                                                        borderRadius="full"
                                                        bg={i < strength ? tones[strength - 1] : "border"}
                                                        transition="background 0.2s"
                                                    />
                                                );
                                            })}
                                            <Text textStyle="label" color="muted" ml={1} whiteSpace="nowrap">
                                                {newPassword.length < 4 ? t('profile.strengthWeak') : newPassword.length < 8 ? t('profile.strengthFair') : newPassword.length < 12 ? t('profile.strengthGood') : t('profile.strengthStrong')}
                                            </Text>
                                        </Flex>
                                    )}

                                    {pwError && <StatusBanner type="error" message={pwError} />}
                                    {pwSuccess && <StatusBanner type="success" message={t('profile.passwordUpdatedSuccess')} />}

                                    <Flex justify={{ base: "stretch", md: "flex-end" }}>
                                        <Button
                                            bg="primary"
                                            color="onPrimary"
                                            _hover={{ bg: "primaryHover" }}
                                            size="sm"
                                            px={4}
                                            textStyle="body"
                                            borderRadius="control"
                                            type="submit"
                                            minH={{ base: 12, md: "auto" }}
                                            loading={pwLoading}
                                            w={{ base: "full", md: "auto" }}
                                        >
                                            {t('profile.changePasswordButton')}
                                        </Button>
                                    </Flex>
                                </Stack>
                            </form>
                        </SectionCard>

                        {/* Fora do grupo de linhas: a única ação de saída da superfície, separada
                             como no AccountPanel do app/. */}
                        <Stack gap={4}>
                            {userIsSuperuser && (
                                <Stack gap={2} data-account-rows>
                                    <Button
                                        variant="ghost"
                                        color="text"
                                        border="1px solid"
                                        borderColor="border"
                                        borderRadius="control"
                                        bg="surface"
                                        _hover={{ bg: "surfaceContainer.high" }}
                                        onClick={() => setStepDownDialogOpen(true)}
                                        loading={demoteLoading}
                                        disabled={isLastSuperuser}
                                        w="full"
                                        justifyContent="flex-start"
                                        gap={2}
                                        textStyle="body"
                                    >
                                        <MdShield />
                                        {t('profile.stepDownButton')}
                                    </Button>
                                    {isLastSuperuser && (
                                        <Text textStyle="bodySm" color="muted" px={1}>
                                            {t('profile.stepDownLastSuperuserHelp')}
                                        </Text>
                                    )}
                                </Stack>
                            )}
                            <Button
                                variant="ghost"
                                color="muted"
                                border="1px solid"
                                borderColor="border"
                                borderRadius="control"
                                bg="surface"
                                _hover={{ bg: "surfaceContainer.high" }}
                                onClick={handleLogout}
                                w="full"
                                justifyContent="flex-start"
                                gap={2}
                                textStyle="body"
                            >
                                <MdLogout />
                                {t('profile.signOut')}
                            </Button>
                        </Stack>

                        <Box
                            border="1px solid"
                            borderColor="danger"
                            borderRadius="surface"
                            p={4}
                            bg="surface"
                        >
                            <Text textStyle="label" color="danger" textTransform="uppercase" mb={3}>
                                {t('profile.dangerZoneTitle')}
                            </Text>
                            <Button
                                variant="ghost"
                                color="danger"
                                border="1px solid"
                                borderColor="danger"
                                borderRadius="control"
                                bg="surface"
                                _hover={{ bg: "danger", color: "onDanger" }}
                                onClick={() => setDeleteAccountDialogOpen(true)}
                                w="full"
                                justifyContent="flex-start"
                                gap={2}
                                textStyle="body"
                            >
                                <MdDeleteOutline />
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
