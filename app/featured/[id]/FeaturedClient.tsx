"use client";

import { Project } from "@/types/project";
import { SocialLink } from "@/types/basics";
import Header from "@/components/Header";
import ProjectHeader from "@/components/ProjectHeader";
import ProjectImageCarousel from "@/components/ProjectImageCarousel";
import ProjectFooter from "@/components/ProjectFooter";
import { projectImages } from "@/lib/projectImages";
import Footer from "@/components/Footer";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface FeaturedClientProps {
  name: string;
  socialLinks: SocialLink[];
  project: Project;
  prevProject: Project | null;
  nextProject: Project | null;
}

export default function FeaturedClient({
  name,
  socialLinks,
  project,
  prevProject,
  nextProject,
}: FeaturedClientProps) {
  const router = useRouter();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 640);
    };

    window.addEventListener("resize", checkMobile);
    checkMobile();

    // Cleanup
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // On phones, swiping past the first or last image moves to the
  // previous or next project.
  const goToPrevProject = () => {
    if (isMobile && prevProject) router.push(`/featured/${prevProject.id}`);
  };
  const goToNextProject = () => {
    if (isMobile && nextProject) router.push(`/featured/${nextProject.id}`);
  };

  return (
    <>
      <Header socialLink={socialLinks[0]} />

      <div>
        <div className="justify-center text-dark-1 dark:text-light-1">
          <ProjectHeader
            title={project.name}
            prevId={prevProject?.id}
            nextId={nextProject?.id}
            path="featured"
          />
          <ProjectImageCarousel
            key={project.id}
            images={projectImages(project)}
            name={project.name}
            onSwipePastStart={goToPrevProject}
            onSwipePastEnd={goToNextProject}
          />
          <ProjectFooter
            description={project.description}
            tags={project.tags}
            details={project.details}
            link={project.link}
            path={project.screenshots?.path}
            mobile={project.screenshots?.mobile}
            tablet={project.screenshots?.tablet}
            laptop={project.screenshots?.laptop}
            desktop={project.screenshots?.desktop}
          />
        </div>
      </div>

      <Footer name={name} socialLinks={socialLinks} />
    </>
  );
}
