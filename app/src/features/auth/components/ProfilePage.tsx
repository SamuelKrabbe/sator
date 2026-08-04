import { useState } from "react";
import {
  Box,
  Flex,
  Text,
  Button,
  Stack,
  HStack,
  Icon,
  Image,
  Skeleton,
  SkeletonCircle
} from "@chakra-ui/react";
import {
  LuLogOut,
  LuShield,
  LuFileText,
  LuChevronRight,
  LuCopy,
  LuCheck,
  LuAward
} from "react-icons/lu";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth";
import { useImageURL } from "@/features/images";
import { toaster } from "@/components/ui";
import { useLanguage } from "@/i18n";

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

      <Icon as={LuChevronRight} fontSize="md" color="muted" flexShrink={0} />
    </Flex>
  );
}

export function ProfilePage() {
  const { brand, partner, handleLogout } = useAuth();
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [copied, setCopied] = useState(false);

  // partner is bootstrapped/synced by AuthProvider (cache-first); while a
  // brand has a partner_id but that partner hasn't landed yet, show a skeleton.
  const isLoading = !!brand?.partner_id && !partner;

  const { url: partnerLogoUrl } = useImageURL(partner?.logo_image_id);
  const { url: brandLogoUrl } = useImageURL(brand?.logo_image_id);

  const handleCopyCode = () => {
    if (!brand?.code) return;
    navigator.clipboard.writeText(brand.code);
    setCopied(true);
    
    toaster.create({
      title: t('auth.codeCopiedToast'),
      type: "success",
      duration: 3000,
      closable: true,
    });
    
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Box flex="1" bg="bg">
      <Box px={{ base: 4, md: 6 }} pt={{ base: 4, md: 8 }} maxW="md" mx="auto">
        {/* Hierarchical Brand / Partner Card */}
        <Box
          bg="surface"
          borderRadius="2xl"
          border="1px solid"
          borderColor="border"
          overflow="hidden"
        >
          {/* Top Banner: Partner Authority Badge */}
          <Flex
            bg="pasture.700"
            px={4}
            py={2.5}
            align="center"
            justify="center"
            borderBottom="1px solid"
            borderColor="white/10"
          >
            {isLoading ? (
              <HStack gap={2}>
                <SkeletonCircle size="5" />
                <Skeleton h="10px" w="120px" />
              </HStack>
            ) : partner ? (
              <HStack gap={2} bg="white/10" px={3} py={1} borderRadius="full" backdropFilter="blur(4px)">
                <Icon as={LuAward} color="pasture.200" fontSize="xs" />
                <Text fontSize="2xs" color="white" fontWeight="600" letterSpacing="0.02em">
                  {t('auth.authorizedPartner')}
                </Text>
                {partnerLogoUrl ? (
                  // Agro brand marks are nearly always green, so on the green
                  // banner they disappeared. Same fixed light plate the footer
                  // and the admin grids use.
                  <Box bg="gray.200" px={1} py={0.5} borderRadius="sm" display="inline-flex">
                    <Image src={partnerLogoUrl} alt={partner.name} h="14px" objectFit="contain" />
                  </Box>
                ) : null}
                <Text fontSize="xs" color="white" fontWeight="700">
                  {partner.name}
                </Text>
              </HStack>
            ) : (
              <Text fontSize="2xs" color="white/70" fontWeight="600" letterSpacing="0.05em">
                {t('auth.licensedBrand')}
              </Text>
            )}
          </Flex>

          {/* Main Hero: The Active Brand */}
          <Flex
            direction="column"
            align="center"
            justify="center"
            px={4}
            py={6}
            bgGradient="to-b"
            gradientFrom="pasture.600"
            gradientTo="pasture.700"
          >
            <Flex
              align="center"
              justify="center"
              w="84px"
              h="84px"
              borderRadius="2xl"
              bg="white"
              p={2.5}
              boxShadow="lg"
              mb={3}
              transition="transform 0.2s"
              _hover={{ transform: "scale(1.04)" }}
            >
              <Image
                src={brandLogoUrl ?? undefined}
                alt={brand?.name}
                maxW="100%"
                maxH="100%"
                objectFit="contain"
                borderRadius="xl"
              />
            </Flex>
            <Text
              fontWeight="700"
              fontSize="md"
              color="white"
              letterSpacing="-0.01em"
              textAlign="center"
            >
              {brand?.name || t('auth.myBrand')}
            </Text>
            <Text fontSize="xs" color="pasture.100" opacity={0.8} mt={0.5}>
              {t('auth.activeBrand')}
            </Text>
          </Flex>

          {/* Premium Copyable Field Component */}
          <Box p={5}>
            <Flex
              as="button"
              onClick={handleCopyCode}
              w="full"
              p={3.5}
              bg="border"
              borderRadius="xl"
              border="1px solid"
              borderColor="border/60"
              justify="space-between"
              align="center"
              _hover={{ bg: { _light: "gray.100", _dark: "gray.600" }, cursor: "pointer" }}
              _active={{ bg: { _light: "gray.200", _dark: "gray.500" } }}
              transition="all 0.15s ease"
              textAlign="left"
            >
              <Box>
                <Text
                  fontSize="2xs"
                  fontWeight="700"
                  color="muted"
                  textTransform="uppercase"
                  letterSpacing="0.05em"
                >
                  {t('auth.brandCode')}
                </Text>
                <Text
                  fontSize="sm"
                  color="text"
                  fontWeight="600"
                  fontFamily="mono"
                  mt={0.5}
                >
                  {brand?.code || "—"}
                </Text>
              </Box>

              <HStack gap={1.5} px={3} py={1.5}>
                <Text fontSize="xs" fontWeight="600" color="muted">
                  {copied ? t('auth.copied') : t('auth.copy')}
                </Text>
                <Icon
                  as={copied ? LuCheck : LuCopy}
                  color={copied ? { _light: "green.600", _dark: "green.400" } : "muted"}
                  fontSize="xs"
                />
              </HStack>
            </Flex>
          </Box>
        </Box>

        {/* Clean Menu Form Settings List */}
        <Box mt={6}>
          <Text
            fontSize="2xs"
            fontWeight="700"
            color="muted"
            textTransform="uppercase"
            letterSpacing="0.08em"
            px={2}
            mb={2}
          >
            {t('auth.legal')}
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
                icon={LuShield}
                label={t('legal.privacyPolicy')}
                onClick={() => navigate("/legal/privacy")}
              />
              <Box borderBottomWidth="1px" borderColor="border/40" mx={3} />
              <LegalLink
                icon={LuFileText}
                label={t('legal.termsOfUse')}
                onClick={() => navigate("/legal/terms")}
              />
            </Stack>
          </Box>
        </Box>

        {/* Floating Minimal/Destructive Logout Button Action */}
        <Button
          mt={8}
          size="md"
          color="white"
          bg="danger"
          onClick={handleLogout}
          w="full"
          h="46px"
          justifyContent="center"
          gap={2}
          fontWeight="semibold"
          fontSize="sm"
          borderRadius="lg"
          transition="all 0.2s"
          _hover={{ bg: 'dangerHover' }}
        >
          <Icon as={LuLogOut} fontSize="sm" />
          {t('auth.signOut')}
        </Button>

      </Box>
    </Box>
  );
}
