#ifndef ROUTING_TABLE_H
#define ROUTING_TABLE_H

#include <Arduino.h>
#include <mesh_packet.h>

#define MAX_PARENT_CANDIDATES 3
#define INF_COST 999.0f

enum RouteMode {
    ROUTE_MODE_EXIT = 0,
    ROUTE_MODE_REFUGE = 1,
    ROUTE_MODE_ISOLATED = 2
};

typedef struct {
    uint8_t mac[6];
    float cost;
    float exitCost;
    float refugeCost;
    unsigned long lastSeen;
    uint8_t routePath[MAX_ROUTE_PATH];
    uint8_t routePathLen;
} ParentCandidate;

class RoutingTable {
public:
    RoutingTable(uint8_t satelliteId);
    void purgeExpired(unsigned long timeout);
    void updateCandidate(const uint8_t *mac, float cost, const uint8_t *routePath, uint8_t routePathLen);
    void updateCandidateDual(const uint8_t *mac, float exitCost, float refugeCost, const uint8_t *routePath, uint8_t routePathLen);
    
    bool hasRoute() const { return m_hasRoute; }
    float getCost() const { return m_myCost; }
    float getExitCost() const { return m_exitCost; }
    float getRefugeCost() const { return m_refugeCost; }
    RouteMode getActiveMode() const { return m_activeMode; }

    void setRefugeNode(bool isRefuge) { m_isRefugeNode = isRefuge; }
    bool isRefugeNode() const { return m_isRefugeNode; }

    const uint8_t* getNextHopMac() const { return m_nextHopMac; }
    uint8_t getParentCount() const { return m_parentCount; }
    const ParentCandidate* getCandidates() const { return m_candidates; }
    
    const uint8_t* getParentRoutePath() const { return m_parentRoutePath; }
    uint8_t getParentRoutePathLen() const { return m_parentRoutePathLen; }

    void removeCandidateAtIndex(uint8_t idx);
    void setAllowedNeighbors(const uint8_t* allowedList, uint8_t count);
    bool isAllowedNeighbor(uint8_t neighborId) const;

private:
    uint8_t m_satelliteId;
    ParentCandidate m_candidates[MAX_PARENT_CANDIDATES];
    uint8_t m_parentCount;

    uint8_t m_nextHopMac[6];
    float m_myCost;
    float m_exitCost;
    float m_refugeCost;
    RouteMode m_activeMode;
    bool m_isRefugeNode;
    bool m_hasRoute;

    uint8_t m_parentRoutePath[MAX_ROUTE_PATH];
    uint8_t m_parentRoutePathLen;

    uint8_t m_allowedNeighbors[10];
    uint8_t m_allowedCount;

    void sortCandidates();
    void syncPrimary();
};

#endif // ROUTING_TABLE_H
