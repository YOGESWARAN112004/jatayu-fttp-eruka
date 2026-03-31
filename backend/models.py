from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
import datetime
import hashlib
from database import Base


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def verify_password(password: str, hashed: str) -> bool:
    return hash_password(password) == hashed


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    password_hash = Column(String)
    full_name = Column(String)
    email = Column(String)
    role = Column(String)  # front_desk, network_planner, senior_planner, area_manager, finance_manager, system_admin
    region = Column(String)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    tickets = relationship("Ticket", back_populates="user")
    messages = relationship("ConversationMessage", back_populates="user")


class NetworkSubstation(Base):
    """Seed fiber network substations for Tamil Nadu cities."""
    __tablename__ = "network_substations"
    id = Column(String, primary_key=True)
    name = Column(String)
    city = Column(String)
    lat = Column(Float)
    lon = Column(Float)
    capacity = Column(String)         # high, medium, low
    duct_coverage_pct = Column(Float) # 0.0–1.0, how much existing duct coverage
    region = Column(String)
    coverage_radius_km = Column(Float)
    is_active = Column(Boolean, default=True)


class Ticket(Base):
    __tablename__ = "tickets"
    id = Column(String, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    status = Column(String, default="draft")  # draft, estimating, pending_approval, approved, rejected
    address = Column(String)
    region = Column(String)
    priority = Column(String)  # standard, priority, urgent, emergency
    property_type = Column(String, default="residential")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Route data
    hub_id = Column(String, ForeignKey("network_substations.id"), nullable=True)
    target_lat = Column(Float)
    target_lon = Column(Float)
    straight_line_dist = Column(Float)
    route_dist = Column(Float)

    # Results
    total_cost = Column(Float, nullable=True)
    confidence_score = Column(Float, nullable=True)

    # JSON blobs for full breakdowns
    cost_breakdown = Column(Text, nullable=True)    # JSON
    schedule_data = Column(Text, nullable=True)     # JSON
    policy_data = Column(Text, nullable=True)       # JSON
    distance_data = Column(Text, nullable=True)     # JSON
    agent_logs = Column(Text, nullable=True)        # JSON
    audit_id = Column(String, nullable=True)

    user = relationship("User", back_populates="tickets")
    hub = relationship("NetworkSubstation")


class ConversationMessage(Base):
    """Stores full agent conversation history per user."""
    __tablename__ = "conversation_messages"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    role = Column(String)   # "user" | "assistant" | "system_log"
    content = Column(Text)
    ticket_id = Column(String, nullable=True)  # Link to ticket if this was an estimation
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    user = relationship("User", back_populates="messages")


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(String, primary_key=True, index=True)
    ticket_id = Column(String, ForeignKey("tickets.id"), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    action = Column(String)
    agent = Column(String)
    details = Column(Text)    # JSON full audit data
    audit_hash = Column(String)  # SHA-256 tamper-proof hash
