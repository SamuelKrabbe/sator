import { useState, useEffect } from "react";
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
  FiLogOut, 
  FiShield, 
  FiFileText, 
  FiChevronRight, 
  FiCopy, 
  FiCheck,
  FiAward
} from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth";
import { getPartnerByID } from "@/features/partners";
import { toaster } from "@/components/ui";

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
      _hover={{ bg: "gray.50", transform: "translateX(2px)", cursor: "pointer" }}
      _active={{ bg: "gray.100", transform: "translateX(0)" }}
      transition="all 0.2s cubic-bezier(0.16, 1, 0.3, 1)"
    >
      <Flex 
        align="center" 
        justify="center" 
        w="36px" 
        h="36px" 
        minW="36px"
        bg="gray.50" 
        borderRadius="lg"
        color="gray.600"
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

      <Icon as={FiChevronRight} fontSize="md" color="gray.400" flexShrink={0} />
    </Flex>
  );
}

export function ProfilePage() {
  const { brand, handleLogout } = useAuth();
  const navigate = useNavigate();
  
  const [partner, setPartner] = useState<{ name: string; logo_url?: string } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function fetchPartnerData() {
      if (!brand?.partner_id) return;
      
      try {
        setIsLoading(true);
        const partnerData = await getPartnerByID(brand.partner_id);
        setPartner(partnerData || null);
      } catch (error) {
        console.warn("Unable to retrieve partner data for the profile layout:", error);
      } finally {
        setIsLoading(false);
      }
    }

    fetchPartnerData();
  }, [brand?.partner_id]);

  const handleCopyCode = () => {
    if (!brand?.code) return;
    navigator.clipboard.writeText(brand.code);
    setCopied(true);
    
    toaster.create({
      title: "Código copiado!",
      type: "success",
      duration: 2000,
      closable: true,
    });
    
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Box flex="1" minH="100vh" bg="bg">
      <Box px={{ base: 4, md: 6 }} pt={{ base: 4, md: 8 }} maxW="md" mx="auto">
        {/* Hierarchical Brand / Partner Card */}
        <Box
          bg="surface"
          borderRadius="2xl"
          border="1px solid"
          borderColor="border"
          overflow="hidden"
          boxShadow="sm"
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
                <Icon as={FiAward} color="pasture.200" fontSize="xs" />
                <Text fontSize="2xs" color="white" fontWeight="600" letterSpacing="0.02em">
                  PARCEIRO AUTORIZADO:
                </Text>
                {partner.logo_url ? (
                  <Image src={partner.logo_url} alt={partner.name} h="14px" objectFit="contain" />
                ) : null}
                <Text fontSize="xs" color="white" fontWeight="700">
                  {partner.name}
                </Text>
              </HStack>
            ) : (
              <Text fontSize="2xs" color="white/70" fontWeight="600" letterSpacing="0.05em">
                MARCA LICENCIADA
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
                src={brand?.logo_url}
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
              {brand?.name || "Minha Marca"}
            </Text>
            <Text fontSize="xs" color="pasture.100" opacity={0.8} mt={0.5}>
              Marca Ativa no Sistema
            </Text>
          </Flex>

          {/* Premium Copyable Field Component */}
          <Box p={5}>
            <Flex
              as="button"
              onClick={handleCopyCode}
              w="full"
              p={3.5}
              bg="gray.50"
              borderRadius="xl"
              border="1px solid"
              borderColor="border/60"
              justify="space-between"
              align="center"
              _hover={{ bg: "gray.100", cursor: "pointer" }}
              _active={{ bg: "gray.200" }}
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
                  Código da Marca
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
                <Text fontSize="xs" fontWeight="600" color="gray.600">
                  {copied ? "Copiado" : "Copiar"}
                </Text>
                <Icon
                  as={copied ? FiCheck : FiCopy}
                  color={copied ? "green.600" : "gray.500"}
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
            Legal
          </Text>
          <Box 
            bg="surface" 
            border="1px solid" 
            borderColor="border" 
            borderRadius="2xl" 
            p={1.5} 
            boxShadow="xs"
          >
            <Stack gap={1}>
              <LegalLink
                icon={FiShield}
                label="Política de Privacidade"
                onClick={() => navigate("/legal/privacy")}
              />
              <Box borderBottomWidth="1px" borderColor="border/40" mx={3} />
              <LegalLink
                icon={FiFileText}
                label="Termos de Uso"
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
          bg="red.600"
          onClick={handleLogout}
          w="full"
          h="46px"
          justifyContent="center"
          gap={2}
          fontWeight="semibold"
          fontSize="sm"
          borderRadius="lg"
          transition="all 0.2s"
          boxShadow="xs"
          _hover={{ bg: 'red.700' }}
        >
          <Icon as={FiLogOut} fontSize="sm" />
          Sair
        </Button>

      </Box>
    </Box>
  );
}
