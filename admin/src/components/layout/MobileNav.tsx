import { Flex, Box, Icon, Image } from '@chakra-ui/react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { NAV_ITEMS } from '@/constants/navigation';
import { useAuth } from '@/features/auth';
import { useImageURL } from '@/features/images';

export function MobileNav() {
  const location = useLocation();
  const { user } = useAuth();
  const { url: avatarUrl } = useImageURL(user?.avatar_image_id);

  return (
    <Flex
    display={{ base: 'flex', lg: 'none' }}
    position="fixed"
    bottom="0"
    left="0"
    right="0"
    height="60px"
    bg="surface"
    borderTop="1px solid"
    borderColor="border"
    justifyContent="space-around"
    alignItems="center"
    zIndex="10"
    boxShadow={{ _light: "0 -2px 10px rgba(0,0,0,0.03)", _dark: "0 -2px 10px rgba(0,0,0,0.3)" }}
    >
    {NAV_ITEMS.map((item) => {
      const isActive = location.pathname === item.path;

      return (
        <Box key={item.path} flex="1" height="100%">
            <RouterLink
              to={item.path}
              style={{
                display: 'flex',
                height: '100%',
                width: '100%',
                justifyContent: 'center',
                alignItems: 'center',
                textDecoration: 'none'
              }}
            >
                {item.path === '/profile' && avatarUrl ? (
                    <Box
                        boxSize="24px"
                        borderRadius="full"
                        overflow="hidden"
                        border="2px solid"
                        borderColor={isActive ? { _light: 'pasture.600', _dark: 'pasture.400' } : 'transparent'}
                        transition="all 0.2s"
                        transform={isActive ? 'scale(1.15)' : 'scale(1)'}
                    >
                        <Image src={avatarUrl} alt={user?.name ?? user?.email ?? 'Avatar'} w="full" h="full" objectFit="cover" />
                    </Box>
                ) : (
                    <Icon
                    as={item.icon}
                    boxSize="24px"
                    color={isActive ? { _light: 'pasture.600', _dark: 'pasture.400' } : 'muted'}
                    transition="all 0.2s"
                    transform={isActive ? 'scale(1.15)' : 'scale(1)'}
                    />
                )}
            </RouterLink>
        </Box>
      );
    })}
    </Flex>
  );
}
